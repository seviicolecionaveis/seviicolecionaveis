/** Regras puras das sugestões de troca por produtos com o mesmo nome. */

export const CONDITION_ORDER = ["M", "NM", "SP", "MP", "HP", "D"];

export interface CartAlternative {
  id: string;
  cardId: string;
  name: string;
  image: string;
  collection: string;
  number: string;
  finish: string;
  language: string;
  condition: string;
  ligaSubcategory?: string;
  unitPrice: number;
  maxStock: number;
  /** O que muda em relação ao item original. */
  differences: string[];
}

export interface AlternativeRef {
  collection: string;
  number: string;
  finish: string;
  language: string;
  condition: string;
  unitPrice: number;
}

/** Mesmo nome ignorando acentos, maiúsculas e espaços repetidos. */
export function normalizeName(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

/** Padrão de busca que aceita qualquer acentuação; o resultado é conferido com normalizeName. */
export function nameLikePattern(value: string): string {
  let out = "";
  for (const ch of value.normalize("NFC").trim()) {
    if (ch === "%" || ch === "_" || ch === "\\") out += "\\" + ch;
    else if (/[aeioucn]/i.test(normalizeName(ch)) || ch.charCodeAt(0) > 127) out += "_";
    else out += ch;
  }
  return out;
}

const brl = (cents: number) => `R$ ${(cents / 100).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}`;

export function priceDifference(originalPrice: number, otherPrice: number): string | null {
  const diff = Math.round(otherPrice * 100) - Math.round(originalPrice * 100);
  if (diff === 0) return null;
  return diff > 0 ? `+ ${brl(diff)}` : `${brl(-diff)} mais barata`;
}

export function describeDifferences(original: AlternativeRef, other: AlternativeRef): string[] {
  const out: string[] = [];
  if (other.collection !== original.collection) out.push("Outra coleção");
  else if (other.number !== original.number) out.push("Outra numeração");
  if (other.language !== original.language) out.push(`Idioma: ${other.language}`);
  if (other.finish !== original.finish) out.push(`Acabamento: ${other.finish}`);
  if (other.condition !== original.condition) out.push(`Condição: ${other.condition}`);
  const price = priceDifference(original.unitPrice, other.unitPrice);
  if (price) out.push(price);
  return out;
}

const conditionRank = (c: string) => {
  const i = CONDITION_ORDER.indexOf(c);
  return i === -1 ? CONDITION_ORDER.length : i;
};

/** Mais parecidas primeiro: mesma coleção, mesmo idioma, condição igual ou melhor, menor diferença de preço. */
export function rankAlternatives<T extends AlternativeRef>(original: AlternativeRef, others: T[]): T[] {
  const score = (o: T) => [
    o.collection === original.collection ? 0 : 1,
    o.language === original.language ? 0 : 1,
    conditionRank(o.condition) <= conditionRank(original.condition) ? 0 : 1,
    Math.abs(Math.round(o.unitPrice * 100) - Math.round(original.unitPrice * 100)),
  ];
  return [...others].sort((a, b) => {
    const sa = score(a);
    const sb = score(b);
    for (let i = 0; i < sa.length; i++) {
      const d = (sa[i] ?? 0) - (sb[i] ?? 0);
      if (d !== 0) return d;
    }
    return 0;
  });
}

/** Quantidade ao trocar: mantém a pedida, limitada ao estoque da nova opção. */
export function swapQuantity(wanted: number, optionStock: number): { quantity: number; reduced: boolean } {
  const quantity = Math.max(1, Math.min(wanted, optionStock));
  return { quantity, reduced: quantity < wanted };
}
