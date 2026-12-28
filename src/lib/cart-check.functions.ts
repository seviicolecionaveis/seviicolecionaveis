import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const LineSchema = z.object({
  id: z.string().min(1).max(700),
  cardId: z.string().min(1).max(500),
  name: z.string().min(1).max(300),
  collection: z.string().max(200).nullable().optional(),
  number: z.string().max(50).nullable().optional(),
  finish: z.string().max(60),
  language: z.string().max(60),
  condition: z.string().max(20).nullable().optional(),
  ligaSubcategory: z.string().max(40).nullable().optional(),
});

/** Estoque e preço atuais de cada linha do carrinho (leitura pública do catálogo, sem dados de clientes). */
export const checkCart = createServerFn({ method: "POST" })
  .inputValidator((data: unknown) => z.object({ lines: z.array(LineSchema).max(500) }).parse(data))
  .handler(async ({ data }) => {
    const { checkCartLinesServer, optionalUserId } = await import("./cart-check.server");
    return { lines: await checkCartLinesServer(data.lines, await optionalUserId()) };
  });

/** Opções em estoque com o mesmo nome de um item do carrinho. */
export const findCartAlternatives = createServerFn({ method: "POST" })
  .inputValidator((data: unknown) =>
    z.object({ line: LineSchema.extend({ unitPrice: z.number().min(0).max(100000) }) }).parse(data))
  .handler(async ({ data }) => {
    const { findAlternativesServer, optionalUserId } = await import("./cart-check.server");
    return { options: await findAlternativesServer(data.line, await optionalUserId()) };
  });

/** Confere somente o pedido Pix pendente do próprio cliente, sem mudar valores nem pagamento. */
export const checkPendingOrderStock = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => z.object({ orderId: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }) => {
    const { data: order, error } = await context.supabase.from("orders")
      .select("id, user_id, status, origin").eq("id", data.orderId).eq("user_id", context.userId).maybeSingle();
    if (error || !order) throw new Error("Pedido não encontrado.");
    if (order.status !== "pending" || order.origin === "auction") return { shortages: [] };
    const { data: items, error: itemsError } = await context.supabase.from("order_items")
      .select("id, card_id, card_name, collection, card_number, finish, language, condition, liga_subcategory, quantity")
      .eq("order_id", order.id);
    if (itemsError) throw new Error("Não foi possível conferir o pedido.");
    const lines = (items ?? []).map(i => ({ id: i.id, cardId: i.card_id ?? "", name: i.card_name ?? "Item",
      collection: i.collection, number: i.card_number, finish: i.finish ?? "", language: i.language ?? "", condition: i.condition, ligaSubcategory: i.liga_subcategory }));
    const { checkCartLinesServer } = await import("./cart-check.server");
    const checked = await checkCartLinesServer(lines, context.userId);
    const shortages = (items ?? []).flatMap(i => {
      const c = checked.find(c => c.id === i.id);
      return c?.available != null && c.available < i.quantity
        ? [{ name: i.card_name ?? "Item", wanted: i.quantity, available: c.available }] : [];
    });
    if (shortages.length) {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const { error: notificationError } = await supabaseAdmin.from("admin_notifications").upsert({
        kind: "stock_shortage", action: "review", source: "system",
        title: `Pix pendente: confira o estoque — ${shortages.map(s => s.name).join(", ")}`.slice(0, 300),
        target_type: "order", target_id: order.id, target_code: `#${order.id.slice(0, 8).toUpperCase()}`,
        details: { shortages, payment: "pending" }, dedupe_key: `pending-stock-shortage|${order.id}`,
      }, { onConflict: "dedupe_key", ignoreDuplicates: true });
      if (notificationError) console.error("[pending-stock-shortage]", notificationError.message);
    }
    return { shortages };
  });
