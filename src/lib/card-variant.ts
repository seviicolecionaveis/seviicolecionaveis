/**
 * Cartas de Liga podem ter mais de um cadastro com o mesmo nome, coleção, número,
 * acabamento, idioma e condição, diferindo só no subtipo (Normal / Foil / Double Rare).
 * Carrinho e pagamento escolhem a carta com a mesma regra para nunca divergirem de preço.
 */
export interface VariantCandidate {
  id: string;
  liga_subcategory?: string | null;
  stock?: number | null;
  event_reserved?: number | null;
  base_price_cents?: number | null;
}

const available = (r: VariantCandidate) => Math.max(0, Number(r.stock ?? 0) - Number(r.event_reserved ?? 0));

/**
 * Com subtipo informado, só serve a carta daquele subtipo. Sem subtipo (carrinhos
 * antigos, app, listas), vale o que a vitrine mostrava: a opção em estoque mais barata.
 */
export function pickCardVariant<T extends VariantCandidate>(rows: T[], wanted?: string | null): T | undefined {
  const sub = (wanted ?? "").trim();
  if (sub) return rows.find((r) => (r.liga_subcategory ?? "") === sub);
  if (rows.length <= 1) return rows[0];
  return [...rows].sort((a, b) => {
    const stock = Number(available(b) > 0) - Number(available(a) > 0);
    if (stock !== 0) return stock;
    const price = Number(a.base_price_cents ?? Infinity) - Number(b.base_price_cents ?? Infinity);
    if (price !== 0 && !Number.isNaN(price)) return price;
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  })[0];
}

export function variantLabel(finish: string, ligaSubcategory?: string | null): string {
  return finish === "Liga" && ligaSubcategory ? `Liga · ${ligaSubcategory}` : finish;
}

/** Chave da linha do carrinho; o subtipo entra só quando existe, mantendo as chaves antigas. */
export function variantCartId(cardId: string, finish: string, language: string, condition: string, ligaSubcategory?: string | null): string {
  const base = `${cardId}|${finish}|${language}|${condition}`;
  return ligaSubcategory ? `${base}|${ligaSubcategory}` : base;
}
