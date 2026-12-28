import { OrderOriginBadge } from "@/components/admin/OrderOriginBadge";
import { useScheduleExceptions } from "@/hooks/useScheduleExceptions";
import { ExceptionBadge } from "@/components/admin/ScheduleExceptionNotice";
import { ORDER_STATUSES, ORDER_STATUS_LABELS, PAID_ORDER_STATUSES } from "@/lib/order-status";
import { createFileRoute, Link, Outlet, useLocation, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { ORDER_LIST_COLUMNS } from "@/lib/order-list-columns";
import { loadShippingPages } from "@/lib/shipping-pagination";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { AdminCancellationBell } from "@/components/AdminCancellationBell";
import { AdminSidebar } from "@/components/admin/AdminSidebar";
import { ChevronRight, ImageOff, Search } from "lucide-react";
import { HandDeliveryFeeBadge } from "@/components/admin/HandDeliveryFeeBadge";
import { isHandDeliveryArea, HAND_DELIVERY_OUT_OF_AREA_WARNING } from "@/lib/hand-delivery";
import { FulfillmentFilters, ModalityBadge, matchesFulfillmentFilter, DEFAULT_FULFILLMENT_FILTER } from "@/components/admin/FulfillmentFilters";
import { useAdminNotifications } from "@/hooks/useAdminNotifications";
import { modalityOfOrder } from "@/lib/fulfillment-alerts";
import { effectiveFulfillment } from "@/lib/fulfillment-groups";
import { FulfillmentGroupBadge } from "@/components/FulfillmentGroupBadge";



export const Route = createFileRoute("/admin")({
  head: () => ({ meta: [
    { title: "Admin — Sevii Colecionáveis" },
    { name: "description", content: "Acompanhe e gerencie os pedidos da Sevii Colecionáveis." },
    { property: "og:title", content: "Admin — Sevii Colecionáveis" },
    { property: "og:description", content: "Acompanhe e gerencie os pedidos da Sevii Colecionáveis." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary_large_image" },
  ] }),
  validateSearch: (search: { focus?: string }): { focus?: string } => ({
    focus: typeof search.focus === "string" ? search.focus : undefined,
  }),
  component: AdminPage,
});

const STATUSES = ORDER_STATUSES;
const STATUS_LABEL = ORDER_STATUS_LABELS;

const SHIPPING_METHODS = ["fixed", "arrange", "card_stack", "arte_em_cards", "presencial", "superfrete", "delivery_app", "to_define"] as const;
const SHIPPING_METHOD_LABEL: Record<string, string> = {
  fixed: "Frete fixo",
  superfrete: "SuperFrete",
  arte_em_cards: "Retirada na Arte em Cards",
  card_stack: "Pilha de Cartas",
  presencial: "Retirada presencial",
  arrange: "Envio a combinar",
  delivery_app: "Aplicativo de entrega",
  to_define: "Definir depois",
};

function AdminPage() {
  const { user, isAdmin, loading: authLoading } = useAuth();
  const nav = useNavigate();
  const location = useLocation();
  const search = Route.useSearch();
  const [orders, setOrders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [groupFilter, setGroupFilter] = useState<string | null>(null);
  const [onlyExceptions, setOnlyExceptions] = useState(false);
  const exceptions = useScheduleExceptions(!!isAdmin);
  const ALL_STATUSES = [...STATUSES, "cancellation_requested"] as const;
  const [selectedStatuses, setSelectedStatuses] = useState<string[]>(() => {
    if (typeof window === "undefined") return [...ALL_STATUSES];
    const raw = localStorage.getItem("admin-orders-filter-v3");
    if (!raw) return [...ALL_STATUSES];
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    } catch {}
    return [...ALL_STATUSES];
  });

  const [selectedShippingMethods, setSelectedShippingMethods] = useState<string[]>(() => {
    if (typeof window === "undefined") return [...SHIPPING_METHODS];
    const raw = localStorage.getItem("admin-orders-shipping-filter-v2");
    if (!raw) return [...SHIPPING_METHODS];
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    } catch {}
    return [...SHIPPING_METHODS];
  });


  useEffect(() => {
    if (typeof window !== "undefined") {
      localStorage.setItem("admin-orders-filter-v3", JSON.stringify(selectedStatuses));
    }
  }, [selectedStatuses]);

  useEffect(() => {
    if (typeof window !== "undefined") {
      localStorage.setItem("admin-orders-shipping-filter-v2", JSON.stringify(selectedShippingMethods));
    }
  }, [selectedShippingMethods]);

  const toggleStatus = (s: string) => {
    setSelectedStatuses((curr) =>
      curr.includes(s) ? curr.filter((x) => x !== s) : [...curr, s],
    );
  };

  const toggleShippingMethod = (s: string) => {
    setSelectedShippingMethods((curr) =>
      curr.includes(s) ? curr.filter((x) => x !== s) : [...curr, s],
    );
  };
  const isOrdersRoute = location.pathname === "/admin";
  const [ff, setFf] = useState(DEFAULT_FULFILLMENT_FILTER);
  const { unreadTargets } = useAdminNotifications(300);
  const focusId = search.focus;
  const focusRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!authLoading) {
      if (!user) nav({ to: "/auth" });
      else if (!isAdmin) nav({ to: "/" });
    }
  }, [authLoading, user, isAdmin, nav]);

  const loadRef = useRef<(showSpinner?: boolean) => Promise<void>>(async () => {});
  const loadState = useRef({ running: false, again: false });
  loadRef.current = async (showSpinner = false) => {
    // Uma carga por vez: avisos em tempo real durante a carga só pedem mais uma ao final.
    if (loadState.current.running) { loadState.current.again = true; return; }
    loadState.current.running = true;
    if (showSpinner) setLoading(true);
    setLoadError(false);
    try {
      // A lista só precisa de imagem, nome e quantidade de cada item; o QR do Pix fica de fora.
      // Páginas pequenas com novas tentativas: em conexão lenta uma resposta grande falhava e a lista ficava vazia.
      const data = await loadShippingPages(async (from, to) => {
        const { data: page, error } = await (supabase as any)
          .from("orders")
          .select(`${ORDER_LIST_COLUMNS}, order_items(id, card_name, card_image, quantity)`)
          .order("created_at", { ascending: false })
          .order("id", { ascending: false })
          .range(from, to);
        if (error) throw error;
        return (page ?? []) as any[];
      }, {
        pageSize: 150,
        retries: 3,
        // Na primeira carga os pedidos mais recentes aparecem assim que chegam.
        onProgress: showSpinner ? (rows) => { setOrders(rows.map(effectiveFulfillment)); setLoading(false); setLoadingMore(true); } : undefined,
      });
      setOrders(data.map(effectiveFulfillment));
    } catch (e) {
      console.error("[admin] falha ao carregar pedidos", e);
      setLoadError(true);
    }
    setLoading(false);
    setLoadingMore(false);
    loadState.current.running = false;
    if (loadState.current.again) { loadState.current.again = false; void loadRef.current(false); }
  };

  useEffect(() => {
    if (isAdmin && isOrdersRoute) loadRef.current(true);
  }, [isAdmin, isOrdersRoute]);

  useEffect(() => {
    if (!isAdmin || !isOrdersRoute) return;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const scheduleReload = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => { loadRef.current(false); }, 400);
    };
    const channel = supabase
      .channel("admin-orders-list")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "orders" },
        scheduleReload,
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "order_items" },
        scheduleReload,
      )
      .subscribe();
    return () => {
      if (timer) clearTimeout(timer);
      supabase.removeChannel(channel);
    };
  }, [isAdmin, isOrdersRoute]);

  const groupCounts = useMemo(() => {
    const counts = new Map<unknown, number>();
    for (const o of orders) counts.set(o.fulfillment_group_id, (counts.get(o.fulfillment_group_id) ?? 0) + 1);
    return counts;
  }, [orders]);

  // Desenha a lista aos poucos: milhares de cartões de uma vez travam a tela.
  const PAGE = 50;
  const [shown, setShown] = useState(PAGE);
  useEffect(() => { setShown(PAGE); }, [searchQuery, selectedStatuses, selectedShippingMethods, ff, groupFilter, onlyExceptions]);

  useEffect(() => {
    if (!focusId || orders.length === 0) return;
    const target = orders.find((o) => o.id === focusId);
    if (!target) return;
    setSelectedStatuses((curr: string[]) => (curr.includes(target.status) ? curr : [...curr, target.status]));
  }, [focusId, orders]);

  useEffect(() => {
    if (!focusId || loading) return;
    const t = setTimeout(() => {
      focusRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 100);
    return () => clearTimeout(t);
  }, [focusId, loading, orders]);


  if (authLoading || !isAdmin) {
    return <div className="min-h-screen grid place-items-center text-sm text-muted-foreground">Carregando...</div>;
  }

  if (!isOrdersRoute) {
    return (
      <div className="min-h-screen bg-background flex">
        <AdminSidebar />
        <div className="flex-1 min-w-0">
          <Outlet />
        </div>
      </div>
    );
  }

  const query = searchQuery.trim().toLowerCase();

  const filtered = orders.filter((o) => {
    if (groupFilter && o.fulfillment_group_id !== groupFilter) return false;
    if (onlyExceptions && !exceptions[o.id]) return false;
    // Pedidos de leilão são geridos exclusivamente em /admin/pedidos-leilao
    if (o.origin === "auction") return false;
    if (!selectedStatuses.includes(o.status)) return false;
    if (!selectedShippingMethods.includes(o.shipping_method ?? "")) return false;
    if (!matchesFulfillmentFilter(ff, { id: o.id, modality: modalityOfOrder(o), eventId: o.event_id, scheduledAt: o.scheduled_at, feeStatus: (o as any).hand_delivery_fee_status }, unreadTargets)) return false;
    const items: any[] = o.order_items ?? [];

    if (!query) return true;
    const matchId = o.id.toLowerCase().includes(query) || o.id.slice(0, 8).toLowerCase().includes(query);
    const matchName = (o.recipient_name ?? "").toLowerCase().includes(query);
    const matchEmail = (o.email ?? "").toLowerCase().includes(query);
    const matchItem = items.some((it) => (it.card_name ?? "").toLowerCase().includes(query));
    return matchId || matchName || matchEmail || matchItem;
  });

  const focusIndex = focusId ? filtered.findIndex((o) => o.id === focusId) : -1;
  const visibleOrders = filtered.slice(0, Math.max(shown, focusIndex + 1));

  return (
    <div className="min-h-screen bg-background flex">
      <AdminSidebar />
      <div className="flex-1 min-w-0">
      <header className="border-b border-border px-4 py-4">
        <div className="mx-auto max-w-6xl flex items-center justify-between gap-4">
          <Link to="/" className="text-sm font-bold uppercase tracking-widest">Sevii Colecionáveis · Admin</Link>
          <AdminCancellationBell />
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-8">

        <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-bold">Pedidos ({filtered.length})</h1>
            <Link to="/admin/pedido-manual" className="inline-flex items-center rounded-md bg-primary px-3 py-1.5 text-sm font-semibold text-primary-foreground hover:opacity-90">Novo pedido manual</Link>
          </div>
          <div className="flex flex-wrap gap-3">
            <div className="rounded-lg border border-border bg-card p-3">
              <div className="flex items-center justify-between gap-3 mb-2">
                <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Filtrar por status</p>
                <div className="flex gap-2 text-[10px]">
                  <button
                    onClick={() => setSelectedStatuses([...ALL_STATUSES])}
                    className="text-foreground hover:underline font-semibold"
                  >
                    Todos
                  </button>
                  <span className="text-muted-foreground">·</span>
                  <button
                    onClick={() => setSelectedStatuses([])}
                    className="text-foreground hover:underline font-semibold"
                  >
                    Nenhum
                  </button>
                </div>
              </div>
              <div className="flex flex-wrap gap-x-4 gap-y-1.5">
                {ALL_STATUSES.map((s) => (
                  <label key={s} className="flex items-center gap-2 text-xs cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={selectedStatuses.includes(s)}
                      onChange={() => toggleStatus(s)}
                      className="h-4 w-4 rounded border-border accent-foreground"
                    />
                    {STATUS_LABEL[s]}
                  </label>
                ))}
              </div>
            </div>
            <div className="rounded-lg border border-border bg-card p-3">
              <div className="flex items-center justify-between gap-3 mb-2">
                <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Filtrar por entrega</p>
                <div className="flex gap-2 text-[10px]">
                  <button
                    onClick={() => setSelectedShippingMethods([...SHIPPING_METHODS])}
                    className="text-foreground hover:underline font-semibold"
                  >
                    Todos
                  </button>
                  <span className="text-muted-foreground">·</span>
                  <button
                    onClick={() => setSelectedShippingMethods([])}
                    className="text-foreground hover:underline font-semibold"
                  >
                    Nenhum
                  </button>
                </div>
              </div>
              <div className="flex flex-wrap gap-x-4 gap-y-1.5">
                {SHIPPING_METHODS.map((s) => (
                  <label key={s} className="flex items-center gap-2 text-xs cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={selectedShippingMethods.includes(s)}
                      onChange={() => toggleShippingMethod(s)}
                      className="h-4 w-4 rounded border-border accent-foreground"
                    />
                    {SHIPPING_METHOD_LABEL[s]}
                  </label>
                ))}
              </div>
            </div>
          </div>
        </div>




        <div className="mb-4"><FulfillmentFilters value={ff} onChange={setFf} count={filtered.length} /></div>
        {groupFilter && <a href="#" onClick={(e) => { e.preventDefault(); setGroupFilter(null); }} className="block mb-3 text-sm underline">Mostrar todos os pedidos</a>}

        <div className="relative mb-6">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Buscar por nº do pedido, nome do cliente ou nome da carta..."
            className="w-full rounded-lg border border-border bg-card py-2.5 pl-9 pr-4 text-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
          />
        </div>
        <label className="mb-4 inline-flex items-center gap-1.5 rounded-md border border-amber-300 bg-amber-50 px-2 py-1 text-xs"><input type="checkbox" checked={onlyExceptions} onChange={(e) => setOnlyExceptions(e.target.checked)} />Com exceção</label>

        {loadError && (
          <div role="alert" className="mb-4 flex flex-wrap items-center gap-3 rounded-lg border border-destructive/40 bg-destructive/5 px-3 py-2 text-sm">
            <span>Não foi possível carregar {orders.length > 0 ? "todos os pedidos" : "os pedidos"}. Verifique a conexão.</span>
            <button type="button" onClick={() => loadRef.current(orders.length === 0)} className="rounded-md border border-border bg-card px-3 py-1 font-medium hover:bg-muted">Tentar novamente</button>
          </div>
        )}
        {loadingMore && <p className="mb-3 text-xs text-muted-foreground">Carregando pedidos mais antigos... ({orders.length} até agora)</p>}
        {loading ? (
          <p className="text-sm text-muted-foreground">Carregando...</p>
        ) : loadError && orders.length === 0 ? null : filtered.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nenhum pedido.</p>
        ) : (
          <div className="space-y-3">
            {visibleOrders.map((o) => {
              const items: any[] = o.order_items ?? [];
              const totalQty = items.reduce((s, it) => s + (it.quantity ?? 0), 0);
              const visible = items.slice(0, 5);
              const extra = items.length - visible.length;
              const isHighlight = o.id === focusId;
              const isCancellation = o.status === "cancellation_requested";
              return (
                <Link
                  key={o.id}
                  to="/admin/orders/$orderId"
                  params={{ orderId: o.id }}
                  ref={isHighlight ? (focusRef as any) : undefined}
                  className={`group flex items-center gap-4 rounded-xl border bg-card p-4 hover:border-foreground/40 hover:shadow-sm transition ${
                    isHighlight
                      ? "border-orange-500 ring-2 ring-orange-300"
                      : isCancellation
                        ? "border-orange-300"
                        : "border-border"
                  }`}
                >
                  <div className="flex shrink-0 -space-x-2">
                    {visible.map((it: any) => (
                      <div
                        key={it.id}
                        className="h-16 w-12 rounded-md overflow-hidden bg-secondary border-2 border-card ring-1 ring-border grid place-items-center"
                      >
                        {it.card_image ? (
                          <img
                            src={it.card_image}
                            alt={it.card_name}
                            className="h-full w-full object-cover"
                            loading="lazy"
                            onError={(e) => {
                              (e.currentTarget as HTMLImageElement).style.display = "none";
                            }}
                          />
                        ) : (
                          <ImageOff className="h-4 w-4 text-muted-foreground" />
                        )}
                      </div>
                    ))}
                    {extra > 0 && (
                      <div className="h-16 w-12 rounded-md border-2 border-card ring-1 ring-border bg-secondary grid place-items-center text-xs font-semibold text-muted-foreground">
                        +{extra}
                      </div>
                    )}
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-xs font-mono text-muted-foreground">#{o.id.slice(0, 8)}</p>
                      {exceptions[o.id] && <ExceptionBadge reason={exceptions[o.id]} />}
                      <FulfillmentGroupBadge order={o} count={groupCounts.get(o.fulfillment_group_id) ?? 0} onClick={() => setGroupFilter(o.fulfillment_group_id)} />
                      {o.origin === "manual" && <span className="inline-block rounded bg-foreground text-background px-1.5 py-0.5 text-[10px] font-bold uppercase">Manual</span>}
                      <OrderOriginBadge origin={o.origin} />
                      <ModalityBadge modality={modalityOfOrder(o)} scheduledAt={o.scheduled_at} unread={unreadTargets.has(o.id)} />
                      {o.schedule_kind === "delivery" && <HandDeliveryFeeBadge status={(o as any).hand_delivery_fee_status} />}
                      {o.schedule_kind === "delivery" && !isHandDeliveryArea(o) && (
                        <span className="inline-block rounded bg-destructive/10 text-destructive px-1.5 py-0.5 text-[10px] font-bold">{HAND_DELIVERY_OUT_OF_AREA_WARNING}</span>
                      )}
                      {o.reschedule_required && <span className="inline-block rounded bg-amber-100 text-amber-900 px-1.5 py-0.5 text-[10px] font-bold">Retirada reaberta</span>}
                      <span
                        className={`text-[10px] px-2 py-0.5 rounded-full font-semibold uppercase tracking-wide ${
                          isCancellation
                            ? "bg-orange-100 text-orange-800"
                            : o.status === "pending"
                              ? "bg-yellow-100 text-yellow-800"
                              : o.status === "paid"
                                ? "bg-blue-100 text-blue-800"
                                : o.status === "shipped"
                                  ? "bg-purple-100 text-purple-800"
                                  : o.status === "delivered"
                                    ? "bg-green-100 text-green-800"
                                    : o.status === "cancelled"
                                      ? "bg-red-100 text-red-800"
                                      : "bg-secondary text-foreground"
                        }`}
                      >
                        {STATUS_LABEL[o.status] ?? o.status}
                      </span>
                    </div>
                    <p className="text-sm font-semibold mt-1 truncate">{o.recipient_name}</p>
                    <p className="text-xs text-muted-foreground truncate">
                      {o.email}
                      {o.phone ? ` · ${o.phone}` : ""}
                    </p>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      {new Date(o.created_at).toLocaleString("pt-BR", {
                        day: "2-digit",
                        month: "short",
                        year: "numeric",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                      {" · "}
                      {totalQty} {totalQty === 1 ? "item" : "itens"}
                    </p>
                  </div>

                  <div className="text-right shrink-0">
                    <p className="text-base font-bold tabular-nums">
                      R$ {(o.total_cents / 100).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
                    </p>
                    <ChevronRight className="h-5 w-5 text-muted-foreground inline-block mt-1 group-hover:translate-x-0.5 transition" />
                  </div>
                </Link>
              );
            })}
            {visibleOrders.length < filtered.length && (
              <button
                type="button"
                onClick={() => setShown((n) => n + PAGE)}
                className="w-full rounded-lg border border-border bg-card py-3 text-sm font-semibold hover:border-foreground/40"
              >
                Mostrar mais pedidos ({filtered.length - visibleOrders.length} restantes)
              </button>
            )}
          </div>
        )}
      </main>
      </div>
    </div>
  );
}


