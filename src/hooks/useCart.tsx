import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { useServerFn } from "@tanstack/react-start";
import { trackEvent } from "@/lib/analytics";
import { applyCartCheck, type CartChange, type CartNotice } from "@/lib/cart-stock";
import { swapQuantity } from "@/lib/cart-alternatives";
import { checkCart } from "@/lib/cart-check.functions";
import { fetchEventMode } from "@/lib/event-mode";
import { trackCardInterestCart, removeCardInterestCart } from "@/hooks/useCardInterest";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

export interface CartItem {
  id: string; // unique key: cardId|finish|language|condition
  cardId: string;
  name: string;
  image: string;
  collection: string;
  number: string;
  finish: string;
  language: string;
  condition: string;
  /** Subtipo da carta de Liga escolhida (Normal / Foil / Double Rare). */
  ligaSubcategory?: string;
  unitPrice: number;
  quantity: number;
  maxStock: number;
  /** Esgotado: continua visível no carrinho, fora do total, até o cliente decidir. */
  unavailable?: boolean;
  /** Quantidade que o cliente tinha pedido antes de esgotar. */
  wantedQty?: number;
  /** O cliente já viu o aviso deste item esgotado. */
  acked?: boolean;
  /** Unidades que voltaram ao estoque (o item só volta ao total se o cliente pedir). */
  backInStock?: number;
  qtyNotice?: CartNotice;
  /** Preço antigo e novo, em centavos. */
  priceNotice?: CartNotice;
}

export type CartOption = Omit<CartItem, "quantity" | "unavailable" | "wantedQty" | "acked" | "backInStock" | "qtyNotice" | "priceNotice">;

interface CartCtx {
  /** Itens disponíveis: são os únicos que entram no total, na contagem e no pagamento. */
  items: CartItem[];
  /** Itens esgotados, mantidos à vista para o cliente decidir o que fazer. */
  unavailableItems: CartItem[];
  add: (item: Omit<CartItem, "quantity">, qty?: number) => void;
  remove: (id: string) => void;
  setQty: (id: string, qty: number) => void;
  clear: () => void;
  count: number;
  subtotal: number;
  /** Confere estoque e preço atuais; devolve o que mudou nesta conferência. */
  validateStock: () => Promise<CartChange[]>;
  /** A primeira conferência desta visita encontrou mudanças. */
  sinceLastVisit: boolean;
  acknowledgeChanges: () => void;
  removeUnavailable: () => void;
  /** Devolve ao total um item indisponível que voltou ao estoque. */
  restore: (id: string) => void;
  /** Troca (ou soma) um item por outra opção escolhida pelo cliente. */
  swap: (originalId: string, option: CartOption, wanted: number, keepOriginal: boolean) => { quantity: number; reduced: boolean };
  /** Carrinho ou checkout abertos: confere agora e a cada 30s. */
  watch: () => () => void;
}

const Ctx = createContext<CartCtx | null>(null);
const STORAGE = "sevii_cart_v1";
const brl = (cents: number) => `R$ ${(cents / 100).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}`;

/** Texto curto de uma mudança automática, usado nos avisos do carrinho. */
export function cartChangeText(kind: CartChange["kind"], from: number, to: number): string {
  if (kind === "soldout") return "esgotado, fora do total";
  if (kind === "qty") return `você pediu ${from}, ${to === 1 ? "resta" : "restam"} ${to}`;
  return `preço atualizado: ${brl(from)} → ${brl(to)}`;
}

export function CartProvider({ children }: { children: ReactNode }) {
  const [all, setAll] = useState<CartItem[]>([]);
  const [hydrated, setHydrated] = useState(false);
  const [popup, setPopup] = useState<{ name: string; text: string }[]>([]);
  const [sinceLastVisit, setSinceLastVisit] = useState(false);
  const [watchers, setWatchers] = useState(0);
  const allRef = useRef(all);
  allRef.current = all;
  const watchersRef = useRef(0);
  watchersRef.current = watchers;
  const inflight = useRef<Promise<CartChange[]> | null>(null);
  const firstCheckDone = useRef(false);
  const check = useServerFn(checkCart);
  const checkRef = useRef(check);
  checkRef.current = check;

  // Hydrate from localStorage once
  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) setAll(parsed);
      }
    } catch {}
    setHydrated(true);
  }, []);

  // Persist only after hydration to avoid wiping storage with the initial [] state
  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem(STORAGE, JSON.stringify(all));
    } catch {}
  }, [all, hydrated]);

  const items = all.filter((i) => !i.unavailable);
  const unavailableItems = all.filter((i) => i.unavailable);

  const add: CartCtx["add"] = (item, qty = 1) => {
    setAll((prev) => {
      const existing = prev.find((p) => p.id === item.id);
      if (existing && !existing.unavailable) {
        const newQty = Math.min(existing.quantity + qty, existing.maxStock);
        return prev.map((p) => (p.id === item.id ? { ...p, quantity: newQty } : p));
      }
      const fresh: CartItem = { ...item, quantity: Math.min(qty, item.maxStock) };
      // Adicionado de novo pelo catálogo: substitui a cópia indisponível.
      return existing ? prev.map((p) => (p.id === item.id ? fresh : p)) : [...prev, fresh];
    });
    trackEvent("add_to_cart", {
      currency: "BRL",
      value: item.unitPrice * qty,
      items: [{
        item_id: item.id,
        item_name: item.name,
        item_category: item.collection,
        item_variant: `${item.finish}/${item.language}/${item.condition}`,
        price: item.unitPrice,
        quantity: qty,
      }],
    });
    trackCardInterestCart(item.cardId);
  };

  const remove = (id: string) => setAll((p) => {
    const removed = p.find((i) => i.id === id);
    if (removed && !p.some((i) => i.id !== id && i.cardId === removed.cardId)) {
      removeCardInterestCart(removed.cardId);
    }
    return p.filter((i) => i.id !== id);
  });
  const setQty = (id: string, qty: number) =>
    setAll((p) =>
      p.map((i) => (i.id === id && !i.unavailable ? { ...i, quantity: Math.max(1, Math.min(qty, i.maxStock)) } : i)),
    );
  const clear = () => {
    setAll((prev) => {
      const uniqueCardIds = Array.from(new Set(prev.map((i) => i.cardId)));
      uniqueCardIds.forEach((cid) => removeCardInterestCart(cid));
      return [];
    });
  };

  const count = items.reduce((s, i) => s + i.quantity, 0);
  const subtotal = items.reduce((s, i) => s + i.unitPrice * i.quantity, 0);

  const validateStock = useCallback((): Promise<CartChange[]> => {
    if (inflight.current) return inflight.current;
    const run = (async () => {
      const current = allRef.current;
      if (current.length === 0) return [];
      try {
        const { lines } = await checkRef.current({
          data: {
            lines: current.map((i) => ({
              id: i.id, cardId: i.cardId, name: i.name, collection: i.collection, number: i.number,
              finish: i.finish, language: i.language, condition: i.condition, ligaSubcategory: i.ligaSubcategory ?? null,
            })),
          },
        });
        const latest = allRef.current;
        const { changes } = applyCartCheck(latest, lines);
        setAll((prev) => applyCartCheck(prev, lines).items);
        if (changes.length > 0) {
          if (!firstCheckDone.current) setSinceLastVisit(true);
          if (watchersRef.current === 0) {
            setPopup(changes.map((c) => ({
              name: latest.find((i) => i.id === c.id)?.name ?? "Item",
              text: cartChangeText(c.kind, c.from, c.to),
            })));
          }
        }
        firstCheckDone.current = true;
        return changes;
      } catch (e) {
        // Conferência falhou: nunca marcar nada como esgotado por isso.
        console.warn("[cart] conferência de estoque falhou", e);
        return [];
      }
    })();
    inflight.current = run;
    void run.finally(() => { inflight.current = null; });
    return run;
  }, []);

  const hasItems = all.length > 0;

  // Validate stock after hydration and whenever items change (debounced)
  useEffect(() => {
    if (!hydrated || all.length === 0) return;
    const t = setTimeout(() => {
      void validateStock();
    }, 400);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated, all.length]);

  // Revalida ao voltar para a aba, a cada minuto (30s com o carrinho ou o checkout
  // abertos) e quando a loja é pausada/liberada.
  const lastModeRef = useRef<boolean | null>(null);
  const watching = watchers > 0;
  useEffect(() => {
    if (!hydrated || !hasItems) return;
    const run = async () => {
      try {
        const mode = await fetchEventMode();
        const prev = lastModeRef.current;
        lastModeRef.current = mode.enabled;
        if (prev !== null && prev !== mode.enabled) window.dispatchEvent(new CustomEvent("sevii:event-mode", { detail: mode }));
      } catch {}
      void validateStock();
    };
    const onVis = () => { if (document.visibilityState === "visible") void run(); };
    const t = setInterval(() => { if (document.visibilityState === "visible") void run(); }, watching ? 30_000 : 60_000);
    window.addEventListener("focus", onVis);
    document.addEventListener("visibilitychange", onVis);
    return () => {
      clearInterval(t);
      window.removeEventListener("focus", onVis);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [hydrated, hasItems, watching, validateStock]);

  const watch = useCallback(() => {
    setWatchers((n) => n + 1);
    void validateStock();
    return () => setWatchers((n) => Math.max(0, n - 1));
  }, [validateStock]);

  const acknowledgeChanges = () => {
    setSinceLastVisit(false);
    setAll((prev) => prev.map((i) => {
      if (!i.qtyNotice && !i.priceNotice && !(i.unavailable && !i.acked)) return i;
      const { qtyNotice: _q, priceNotice: _p, ...rest } = i;
      return i.unavailable ? { ...rest, acked: true } : rest;
    }));
  };

  const removeUnavailable = () => setAll((prev) => {
    const gone = prev.filter((i) => i.unavailable);
    const kept = prev.filter((i) => !i.unavailable);
    for (const g of gone) if (!kept.some((k) => k.cardId === g.cardId)) removeCardInterestCart(g.cardId);
    return kept;
  });

  const restore = (id: string) => setAll((prev) => prev.map((i) => {
    if (i.id !== id || !i.unavailable || !i.backInStock) return i;
    const { unavailable: _u, wantedQty, acked: _a, backInStock, ...rest } = i;
    const wanted = wantedQty ?? 1;
    const quantity = Math.max(1, Math.min(wanted, backInStock));
    return { ...rest, quantity, maxStock: backInStock,
      ...(quantity < wanted ? { qtyNotice: { from: wanted, to: quantity } } : {}) };
  }));

  const swap: CartCtx["swap"] = (originalId, option, wanted, keepOriginal) => {
    const result = swapQuantity(wanted, option.maxStock);
    setAll((prev) => {
      const fresh: CartItem = { ...option, quantity: result.quantity };
      const already = prev.find((p) => p.id === option.id && !p.unavailable);
      if (already) {
        return prev
          .map((p) => (p.id === option.id
            ? { ...p, unitPrice: option.unitPrice, maxStock: option.maxStock, quantity: Math.min(p.quantity + result.quantity, option.maxStock) }
            : p))
          .filter((p) => keepOriginal || p.id !== originalId);
      }
      return prev.flatMap((p) => {
        if (p.id === originalId) return keepOriginal ? [p, fresh] : [fresh];
        return p.id === option.id ? [] : [p];
      });
    });
    trackCardInterestCart(option.cardId);
    return result;
  };

  return (
    <Ctx.Provider
      value={{
        items, unavailableItems, add, remove, setQty, clear, count, subtotal, validateStock,
        sinceLastVisit, acknowledgeChanges, removeUnavailable, restore, swap, watch,
      }}
    >
      {children}
      <AlertDialog open={popup.length > 0}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {sinceLastVisit ? "Seu carrinho mudou desde a sua última visita" : "Seu carrinho foi atualizado"}
            </AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-2 text-sm">
                <p>Conferimos o estoque e os preços agora. Veja o que mudou:</p>
                <ul className="list-disc pl-5 space-y-1">
                  {popup.map((c, index) => (
                    <li key={index}>
                      <span className="font-semibold text-foreground">{c.name}</span>{" "}
                      <span className="text-muted-foreground">— {c.text}</span>
                    </li>
                  ))}
                </ul>
                <p>Nada foi apagado: abra o carrinho para ver as opções de cada item.</p>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogAction onClick={() => setPopup([])}>Entendi</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Ctx.Provider>
  );
}

export function useCart() {
  const c = useContext(Ctx);
  if (!c) throw new Error("useCart must be used inside CartProvider");
  return c;
}

/** Mantém a conferência do carrinho ativa enquanto a tela estiver aberta. */
export function useCartWatch(active: boolean) {
  const { watch } = useCart();
  useEffect(() => {
    if (!active) return;
    return watch();
  }, [active, watch]);
}
