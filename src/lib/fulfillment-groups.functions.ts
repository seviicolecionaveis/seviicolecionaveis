import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { canGroupOrder, effectiveFulfillment } from "./fulfillment-groups";
import { handDeliveryFeeCents } from "./hand-delivery";
import { validatePickupPoint, validatePickupNotes, PICKUP_LABELS } from "./pickup-points";

export const listFulfillmentCandidates = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ orderId: z.string().uuid().optional() }).parse(d))
  .handler(async ({ data, context }) => {
    let userId = context.userId;
    if (data.orderId) {
      const { data: order, error } = await context.supabase.from("orders").select("user_id").eq("id", data.orderId).maybeSingle();
      if (error || !order) throw new Error("Pedido não encontrado.");
      if (order.user_id !== context.userId) {
        const { data: admin } = await context.supabase.rpc("has_role", { _user_id: context.userId, _role: "admin" });
        if (!admin) throw new Error("Acesso negado.");
      }
      userId = order.user_id;
    }
    const { data: rows, error } = await context.supabase.from("orders").select("*, order_items(card_name,quantity)").eq("user_id", userId).order("created_at");
    if (error) throw new Error("Não foi possível consultar os pedidos.");
    const { data: deliveryAddress, error: addressError } = await context.supabase.from("addresses").select("cep,street,number,complement,neighborhood,city,state").eq("user_id", userId).order("is_default", { ascending: false }).limit(1).maybeSingle();
    if (addressError) throw new Error("Não foi possível consultar o endereço de entrega.");
    return (rows ?? []).filter(canGroupOrder).map((row) => ({ ...effectiveFulfillment(row), delivery_address: deliveryAddress ?? row }));
  });

export const chooseOrderFulfillment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ orderIds: z.array(z.string().uuid()).min(1).max(500), key: z.string().uuid(), kind: z.enum(["pickup", "event", "delivery"]), at: z.string().datetime(), eventId: z.string().uuid().nullable().optional(), pickupPoint: z.enum(["aruana", "aeroporto"]).optional(), existingId: z.string().uuid().nullable().optional() }).parse(d))
  .handler(async ({ data, context }) => {
    if (data.kind === "pickup") {
      const pointError = validatePickupPoint(data.pickupPoint);
      if (pointError) throw new Error(pointError);
    }
    const { data: rows, error } = await context.supabase.from("orders").select("*").in("id", data.orderIds).eq("user_id", context.userId);
    if (error || rows?.length !== data.orderIds.length || rows.some((o) => !canGroupOrder(o))) throw new Error("Há pedidos que não podem ser incluídos.");
    const first = rows[0];
    if (!first) throw new Error("Selecione um pedido.");
    const { validateSchedule, minLeadMs } = await import("./scheduling");
    let eventName: string | null = null;
    if (data.kind === "event") {
      const { data: ev } = await context.supabase.from("events").select("*").eq("id", data.eventId ?? "").maybeSingle();
      if (!ev) throw new Error("Evento não encontrado.");
      const { validateEventSchedule, ymdOfIso } = await import("./events");
      const { localParts } = await import("./scheduling");
      const err = validateEventSchedule({ ...ev, start_time: String(ev.start_time).slice(0, 5), end_time: String(ev.end_time).slice(0, 5), per_day_times: ev.per_day_times as any }, ymdOfIso(data.at), localParts(data.at).time);
      if (err) throw new Error(err);
      eventName = ev.name;
    } else {
      const err = validateSchedule(data.kind, data.at);
      if (err) throw new Error(err);
    }
    let address: any = first;
    if (data.kind === "delivery") {
      const { data: saved } = await context.supabase.from("addresses").select("*").eq("user_id", context.userId).order("is_default", { ascending: false }).limit(1).maybeSingle();
      address = saved ?? first;
      const { isHandDeliveryArea, HAND_DELIVERY_AREA_MESSAGE } = await import("./hand-delivery");
      if (!isHandDeliveryArea(address)) throw new Error(HAND_DELIVERY_AREA_MESSAGE);
    }
    const { applyGroup } = await import("./fulfillment-groups.server");
    if (data.existingId) {
      const { data: members, error: groupError } = await context.supabase.from("orders").select("*").eq("fulfillment_group_id", data.existingId).eq("user_id", context.userId);
      const active = (members ?? []).filter(canGroupOrder);
      const existing = active[0] ? effectiveFulfillment(active[0]) : null;
      if (existing?.schedule_kind === "pickup") {
        const pointError = validatePickupNotes(existing.notes);
        if (pointError) throw new Error(pointError);
      }
      if (groupError || !existing || existing.reschedule_required || existing.scheduled_at !== data.at || existing.schedule_kind !== data.kind || new Date(data.at).getTime() < Date.now() + minLeadMs()) throw new Error("Este agendamento não está mais disponível.");
      return applyGroup([...new Set([...data.orderIds, ...active.map((o) => o.id)])], existing.fulfillment_data as Record<string, unknown>, data.key, { existingId: data.existingId, serviceId: existing.fulfillment_service_order_id });
    }
    return applyGroup(data.orderIds, {
      shipping_method: "arrange", schedule_kind: data.kind, scheduled_at: data.at, event_id: data.kind === "event" ? data.eventId : null,
      notes: data.kind === "event" ? `Retirada em eventos: ${eventName}.` : data.kind === "pickup" ? `Retirada em mãos: ${PICKUP_LABELS[data.pickupPoint ?? "aruana"]}.` : `Entrega em mãos — taxa de R$${((handDeliveryFeeCents(address) ?? 0) / 100).toFixed(2).replace(".", ",")} via Pix.`,
      ...Object.fromEntries(["cep", "street", "number", "complement", "neighborhood", "city", "state"].map((k) => [k, address[k] ?? null])),
      group_shipping_cents: data.kind === "delivery" ? handDeliveryFeeCents(address) : 0, hand_delivery_fee_status: data.kind === "delivery" ? "pending" : null,
    }, data.key, { existingId: data.existingId });
  });
export const openDeliveryFeePix = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ groupId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { openGroupPix } = await import("./hub-pix.server");
    return openGroupPix(context.supabase, context.userId, data.groupId);
  });

export const checkDeliveryFeePix = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ paymentId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { groupPixStatus } = await import("./hub-pix.server");
    return groupPixStatus(context.supabase, data.paymentId);
  });
