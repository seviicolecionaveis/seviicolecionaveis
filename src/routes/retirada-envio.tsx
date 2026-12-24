import { OrderPreparationNotice } from "@/components/OrderPreparationNotice";
import { activePickupPoints, PICKUP_LABELS } from "@/lib/pickup-points";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Bike, CalendarCheck, MapPin } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { ScheduleSlotPicker } from "@/components/ScheduleSlotPicker";
import { EventSlotPicker, type EventSelection } from "@/components/EventSlotPicker";
import { FulfillmentOrderSelection } from "@/components/FulfillmentOrderSelection";
import { listActiveEvents } from "@/lib/events.functions";
import type { PickupEvent } from "@/lib/events";
import { listFulfillmentCandidates, chooseOrderFulfillment, openDeliveryFeePix, checkDeliveryFeePix } from "@/lib/fulfillment-groups.functions";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { MODALITY_LABELS, modalityOfOrder, formatScheduleShort } from "@/lib/fulfillment-alerts";
import { isHandDeliveryArea, handDeliveryFeeCents } from "@/lib/hand-delivery";

export const Route = createFileRoute("/retirada-envio")({
  head: () => ({
    meta: [
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { title: "Envios e Retirada — Sevii Colecionáveis" },
      { name: "description", content: "Escolha como receber seus pedidos pagos: retirada em mãos, retirada em eventos ou entrega em mãos em Aracaju, Barra dos Coqueiros ou Marcos Freire 1 e 2 (Socorro)." },
      { property: "og:title", content: "Envios e Retirada — Sevii Colecionáveis" },
      { property: "og:description", content: "Solicite a modalidade de retirada ou envio dos seus pedidos." },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: RetiradaEnvioPage,
});

type Kind = "pickup" | "event" | "delivery";

function RetiradaEnvioPage() {
  const { user, loading: authLoading } = useAuth();
  const nav = useNavigate();
  const [orders, setOrders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<string[]>([]);
  const [kind, setKind] = useState<Kind>("pickup");
  const [point, setPoint] = useState<"aruana" | "aeroporto">("aruana");
  const [at, setAt] = useState<string | null>(null);
  const [events, setEvents] = useState<PickupEvent[]>([]);
  const [eventSel, setEventSel] = useState<EventSelection | null>(null);
  const [busy, setBusy] = useState(false);
  const [key, setKey] = useState(() => crypto.randomUUID());
  const list = useServerFn(listFulfillmentCandidates);
  const save = useServerFn(chooseOrderFulfillment);
  const openPix = useServerFn(openDeliveryFeePix);
  const checkPix = useServerFn(checkDeliveryFeePix);
  type PixView = Awaited<ReturnType<typeof openPix>>;
  const [pix, setPix] = useState<PixView | null>(null);
  const [pixOpen, setPixOpen] = useState(false);
  const [pixError, setPixError] = useState<string | null>(null);
  const [pixGroup, setPixGroup] = useState<string | null>(null);

  const startPix = async (groupId: string) => {
    setPixGroup(groupId);
    setPix(null);
    setPixError(null);
    setPixOpen(true);
    try {
      setPix(await openPix({ data: { groupId } }));
    } catch (e) {
      setPixError(e instanceof Error ? e.message : "Não foi possível gerar o Pix.");
    }
  };

  useEffect(() => {
    if (!pixOpen || !pix || pix.status === "paid") return;
    const t = setInterval(async () => {
      try {
        const v = await checkPix({ data: { paymentId: pix.paymentId } });
        setPix(v);
        if (v.status === "paid") { toast.success("Pagamento da taxa confirmado!"); load(); }
      } catch { /* tenta de novo */ }
    }, 5000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pixOpen, pix?.paymentId, pix?.status]);

  useEffect(() => {
    if (!authLoading && !user) nav({ to: "/auth" });
  }, [authLoading, user, nav]);

  const load = async () => {
    setLoading(true);
    try {
      const rows = await list({ data: {} });
      setOrders(rows);
    } catch {
      toast.error("Não foi possível consultar seus pedidos.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!user) return;
    load();
    listActiveEvents().then(setEvents).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  const pendingFeeGroups = [...new Map(orders.filter((o: any) => o.fulfillment_group_id && o.schedule_kind === "delivery" && o.hand_delivery_fee_status === "pending").map((o: any) => [o.fulfillment_group_id as string, o])).values()];
  const firstSelected = orders.find((o) => selected.includes(o.id));
  const deliveryAvailable = firstSelected ? isHandDeliveryArea(firstSelected.delivery_address ?? firstSelected) : true;

  const confirm = async () => {
    if (!at || !selected.length) return;
    setBusy(true);
    try {
      const result: any = await save({ data: { orderIds: selected, key, kind, at, pickupPoint: point, eventId: eventSel?.eventId ?? null } });
      toast.success(kind === "delivery" ? "Escolha salva. Pague a taxa de entrega pelo Pix para garantir o agendamento." : "Escolha confirmada nos pedidos selecionados.");
      if (kind === "delivery" && result?.group_id) void startPix(result.group_id);
      setSelected([]);
      setAt(null);
      setEventSel(null);
      setKey(crypto.randomUUID());
      await load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível confirmar.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
      <div className="rounded-2xl border border-border bg-card p-5 sm:p-8 shadow-sm">
      <h1 className="text-2xl font-bold">Envios e Retirada</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Escolha como receber seus pedidos pagos: retirada em mãos, retirada em eventos ou entrega em mãos em Aracaju, Barra dos Coqueiros ou Marcos Freire 1 e 2 (Socorro).
        Dúvidas? Consulte a <Link to="/envios" className="underline">política de envios e retirada</Link>.
      </p>

      {loading ? (
        <p className="mt-8 text-sm text-muted-foreground">Carregando seus pedidos…</p>
      ) : orders.length === 0 ? (
        <p className="mt-8 rounded-md border border-border bg-secondary/30 p-4 text-sm text-muted-foreground">
          Você não tem pedidos pagos aguardando escolha de envio ou retirada no momento.
        </p>
      ) : (
        <div className="mt-6 space-y-6">
          {pendingFeeGroups.length > 0 && (
            <section className="space-y-2 rounded-md border border-primary/40 bg-primary/5 p-3">
              <p className="text-sm font-medium">Taxa de Entrega em mãos aguardando pagamento</p>
              {pendingFeeGroups.map((o: any) => (
                <div key={o.fulfillment_group_id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 text-sm">
                  <span className="min-w-0">{o.scheduled_at ? formatScheduleShort(o.scheduled_at) : "Entrega em mãos"} · R${(((o.group_shipping_cents ?? handDeliveryFeeCents(o.delivery_address ?? o)) ?? 0) / 100).toFixed(2).replace(".", ",")}</span>
                  <Button size="sm" onClick={() => startPix(o.fulfillment_group_id)}>Pagar com Pix</Button>
                </div>
              ))}
            </section>
          )}
          <section className="space-y-2">
            <h2 className="text-sm font-semibold">1. Selecione os pedidos</h2>
            <p className="text-xs text-muted-foreground">Nenhum pedido é marcado automaticamente. A escolha vale somente para os pedidos que você marcar.</p>
            <FulfillmentOrderSelection orders={orders} selected={selected} onChange={setSelected} />
          </section>

          <section className="space-y-2">
            <OrderPreparationNotice />
            <h2 className="text-sm font-semibold">2. Escolha a modalidade</h2>
            <div className="grid gap-2 sm:grid-cols-3">
              <button
                type="button"
                onClick={() => { setKind("pickup"); setAt(null); setEventSel(null); }}
                className={`flex items-start gap-2 rounded-md border p-3 text-left text-sm transition-colors ${kind === "pickup" ? "border-primary bg-primary/5" : "border-border hover:bg-secondary"}`}
              >
                <MapPin className="mt-0.5 h-4 w-4 shrink-0" />
                <span><span className="font-medium">Retirada em mãos</span><span className="block text-xs text-muted-foreground">{activePickupPoints().map((id) => PICKUP_LABELS[id].split(" — ")[0]).join(" ou ")}, seg–sex, 14h–19h</span></span>
              </button>
              <button
                type="button"
                onClick={() => { setKind("event"); setAt(null); }}
                className={`flex items-start gap-2 rounded-md border p-3 text-left text-sm transition-colors ${kind === "event" ? "border-primary bg-primary/5" : "border-border hover:bg-secondary"}`}
              >
                <CalendarCheck className="mt-0.5 h-4 w-4 shrink-0" />
                <span><span className="font-medium">Retirada em eventos</span><span className="block text-xs text-muted-foreground">Nos eventos em que a loja estiver presente</span></span>
              </button>
              <button
                type="button"
                disabled={!deliveryAvailable}
                onClick={() => { setKind("delivery"); setAt(null); setEventSel(null); }}
                className={`flex items-start gap-2 rounded-md border p-3 text-left text-sm transition-colors disabled:opacity-50 ${kind === "delivery" ? "border-primary bg-primary/5" : "border-border hover:bg-secondary"}`}
              >
                <Bike className="mt-0.5 h-4 w-4 shrink-0" />
                <span><span className="font-medium">Entrega em mãos · {firstSelected ? `R$${((handDeliveryFeeCents(firstSelected.delivery_address ?? firstSelected) ?? 0) / 100).toFixed(2).replace(".", ",")}` : "R$15 ou R$25"}</span><span className="block text-xs text-muted-foreground">Aracaju R$15; Barra dos Coqueiros e Marcos Freire 1/2 R$25. A partir das 19h na data escolhida</span></span>
              </button>
            </div>
            {kind === "pickup" && (
              <select
                aria-label="Ponto de retirada"
                className="w-full rounded-md border border-border bg-background p-2 text-sm sm:w-auto"
                value={point}
                onChange={(e) => setPoint(e.target.value as typeof point)}
              >
                {activePickupPoints().map((id) => <option key={id} value={id}>{PICKUP_LABELS[id]}</option>)}
              </select>
            )}
          </section>

          <section className="space-y-2">
            <h2 className="text-sm font-semibold">3. Escolha a data e o horário</h2>
            {kind === "event" ? (
              <EventSlotPicker events={events} value={eventSel} onChange={(v) => { setEventSel(v); setAt(v?.iso ?? null); }} />
            ) : (
              <ScheduleSlotPicker kind={kind} value={at} onChange={setAt} />
            )}
          </section>

          {at && selected.length > 0 && (
            <p className="rounded-md border border-border bg-secondary/30 p-3 text-sm">
              {MODALITY_LABELS[modalityOfOrder({ shipping_method: "arrange", schedule_kind: kind })]} — {formatScheduleShort(at)} para {selected.length} pedido(s).
            </p>
          )}

          <Button className="w-full sm:w-auto" disabled={busy || !at || !selected.length || (kind === "event" && !eventSel)} onClick={confirm}>
            {busy ? "Confirmando…" : kind === "delivery" ? "Confirmar e pagar taxa" : "Confirmar escolha"}
          </Button>
        </div>
      )}
      </div>
      <Dialog open={pixOpen} onOpenChange={setPixOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Pagamento da taxa de entrega</DialogTitle>
            <DialogDescription>Pague pelo Pix para garantir sua Entrega em mãos.</DialogDescription>
          </DialogHeader>
          {pixError ? (
            <div className="space-y-3">
              <p className="text-sm text-destructive">{pixError}</p>
              {pixGroup && <Button variant="outline" onClick={() => startPix(pixGroup)}>Tentar novamente</Button>}
            </div>
          ) : !pix ? (
            <p className="text-sm text-muted-foreground">Gerando o Pix…</p>
          ) : pix.status === "paid" ? (
            <p className="text-sm font-medium">Pagamento confirmado! Sua entrega está garantida.</p>
          ) : (
            <div className="space-y-3 text-center">
              <p className="text-lg font-bold">R${(pix.amountCents / 100).toFixed(2).replace(".", ",")}</p>
              {pix.qrCodeBase64 && <img src={`data:image/png;base64,${pix.qrCodeBase64}`} alt="QR Code Pix" className="mx-auto h-52 w-52" />}
              {pix.qrCode && (
                <>
                  <textarea readOnly value={pix.qrCode} aria-label="Código Pix copia e cola" className="h-20 w-full rounded-md border border-border bg-background p-2 text-xs" />
                  <Button className="w-full" onClick={() => { navigator.clipboard.writeText(pix.qrCode ?? ""); toast.success("Código Pix copiado."); }}>Copiar código Pix</Button>
                </>
              )}
              <p className="text-xs text-muted-foreground">Aguardando pagamento… A confirmação aparece aqui automaticamente.{pix.expiresAt ? ` Pague até ${new Date(pix.expiresAt).toLocaleString("pt-BR", { timeZone: "America/Fortaleza", dateStyle: "short", timeStyle: "short" })}.` : ""}</p>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
