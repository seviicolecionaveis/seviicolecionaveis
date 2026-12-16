/** Regras puras de conferência do carrinho contra o estoque vendável atual. */
export interface CartStockRow { id: string; stock: number | null; event_reserved?: number | null }
export interface CartLine { id: string; cardId: string; quantity: number }

/** Estoque vendável = estoque − unidades levadas a eventos (nunca negativo). */
export function sellableStock(row: CartStockRow | undefined): number {
  if (!row) return 0;
  return Math.max(0, Number(row.stock ?? 0) - Number(row.event_reserved ?? 0));
}

/** Itens cuja quantidade no carrinho excede o disponível, somando linhas da mesma carta. */
export function findCartShortages<T extends CartLine>(items: T[], rows: CartStockRow[]): { item: T; available: number }[] {
  const byId = new Map(rows.map((r) => [r.id, r]));
  const remaining = new Map<string, number>();
  const out: { item: T; available: number }[] = [];
  for (const it of items) {
    if (!remaining.has(it.cardId)) remaining.set(it.cardId, sellableStock(byId.get(it.cardId)));
    const left = remaining.get(it.cardId) ?? 0;
    if (left < it.quantity) out.push({ item: it, available: left });
    remaining.set(it.cardId, Math.max(0, left - it.quantity));
  }
  return out;
}

/** Situação atual de uma linha do carrinho, calculada no servidor com as regras do pagamento. */
export interface CartCheckLine {
  id: string;
  /** Unidades que podem ser compradas agora; null = sem limite conferido (ex.: Ímã). */
  available: number | null;
  /** Preço atual cobrado no pagamento; null = não conferido. */
  priceCents: number | null;
  /** Linhas que dividem o mesmo estoque informam a mesma chave. */
  stockKey: string | null;
}

export interface CartNotice { from: number; to: number }

export interface CheckableCartItem {
  id: string;
  quantity: number;
  unitPrice: number;
  maxStock: number;
  /** Esgotado: fica na lista, fora do total, até o cliente decidir. */
  unavailable?: boolean;
  wantedQty?: number;
  acked?: boolean;
  /** Unidades que voltaram ao estoque de um item indisponível. */
  backInStock?: number;
  qtyNotice?: CartNotice;
  /** Valores em centavos. */
  priceNotice?: CartNotice;
}

export interface CartChange { kind: "soldout" | "qty" | "price"; id: string; from: number; to: number }

/**
 * Aplica a conferência ao carrinho sem remover nada em silêncio:
 * esgotados viram indisponíveis, quantidades são reduzidas ao que existe e
 * preços passam ao valor atual, sempre deixando um aviso no item.
 * Itens indisponíveis nunca voltam sozinhos ao total.
 */
export function applyCartCheck<T extends CheckableCartItem>(
  items: T[],
  results: CartCheckLine[],
): { items: T[]; changes: CartChange[] } {
  const byId = new Map(results.map((r) => [r.id, r]));
  const remaining = new Map<string, number>();
  const key = (r: CartCheckLine) => r.stockKey ?? r.id;
  const left = (r: CartCheckLine) => {
    const k = key(r);
    if (!remaining.has(k)) remaining.set(k, Math.max(0, r.available ?? 0));
    return remaining.get(k) ?? 0;
  };
  const changes: CartChange[] = [];
  let touched = false;

  const pass1 = items.map((item) => {
    const r = byId.get(item.id);
    if (!r || item.unavailable) return item;
    const next: CheckableCartItem = { ...item };
    let changed = false;
    if (r.priceCents != null && r.priceCents > 0) {
      const old = Math.round(item.unitPrice * 100);
      if (old !== r.priceCents) {
        const from = item.priceNotice?.from ?? old;
        next.unitPrice = r.priceCents / 100;
        if (from === r.priceCents) delete next.priceNotice;
        else next.priceNotice = { from, to: r.priceCents };
        changes.push({ kind: "price", id: item.id, from: old, to: r.priceCents });
        changed = true;
      }
    }
    if (r.available != null) {
      const avail = left(r);
      if (avail <= 0) {
        next.unavailable = true;
        next.wantedQty = item.qtyNotice?.from ?? item.quantity;
        next.acked = false;
        delete next.qtyNotice;
        delete next.backInStock;
        // Esgotado: a mudança de preço não interessa enquanto o item estiver fora do total.
        delete next.priceNotice;
        for (let i = changes.length - 1; i >= 0; i--) if (changes[i]?.id === item.id) changes.splice(i, 1);
        changes.push({ kind: "soldout", id: item.id, from: item.quantity, to: 0 });
        changed = true;
      } else if (avail < item.quantity) {
        next.qtyNotice = { from: item.qtyNotice?.from ?? item.quantity, to: avail };
        next.quantity = avail;
        next.maxStock = avail;
        remaining.set(key(r), 0);
        changes.push({ kind: "qty", id: item.id, from: item.quantity, to: avail });
        changed = true;
      } else {
        remaining.set(key(r), avail - item.quantity);
        if (item.maxStock !== avail) {
          next.maxStock = avail;
          changed = true;
        }
      }
    }
    if (!changed) return item;
    touched = true;
    return next as T;
  });

  const pass2 = pass1.map((item) => {
    const r = byId.get(item.id);
    if (!r || !item.unavailable || changes.some((c) => c.id === item.id && c.kind === "soldout")) return item;
    const back = r.available == null ? 0 : left(r);
    const price = r.priceCents != null && r.priceCents > 0 ? r.priceCents / 100 : item.unitPrice;
    if ((item.backInStock ?? 0) === back && price === item.unitPrice) return item;
    const next: CheckableCartItem = { ...item, unitPrice: price };
    if (back > 0) next.backInStock = back;
    else delete next.backInStock;
    touched = true;
    return next as T;
  });

  return { items: touched ? pass2 : items, changes };
}
