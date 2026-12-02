// Regras da Entrega em mãos: área atendida e status do pagamento da taxa (só admin confirma).

export const HAND_DELIVERY_AREA_MESSAGE =
  "A Entrega em mãos é feita somente em Aracaju, Barra dos Coqueiros e Marcos Freire 1 e 2 (Nossa Senhora do Socorro). Escolha outra forma de receber seus pedidos.";
export const HAND_DELIVERY_OUT_OF_AREA_WARNING = "Endereço fora da área de entrega";

function norm(s: string | null | undefined): string {
  return (s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ").trim().toLowerCase();
}

export interface AreaAddress { city?: string | null; state?: string | null; cep?: string | null; neighborhood?: string | null }

export const HAND_DELIVERY_FEE_ARACAJU_CENTS = 1500;
export const HAND_DELIVERY_FEE_METRO_CENTS = 2500;

function isSergipe(a: AreaAddress): boolean {
  const st = norm(a.state);
  return st === "se" || st === "sergipe";
}

/** Marcos Freire 1 ou 2 (aceita "I", "II", "1", "2"); nunca o 3/III. */
export function isMarcosFreire12(neighborhood: string | null | undefined): boolean {
  const n = norm(neighborhood).replace(/^(conjunto|conj\.?|cj\.?)\s+/, "");
  const m = n.match(/^marcos freire(?:\s+(.*))?$/);
  if (!m) return false;
  const rest = (m[1] ?? "").trim();
  return ["1", "2", "i", "ii"].includes(rest);
}

/** Barra dos Coqueiros/SE ou Nossa Senhora do Socorro/SE (somente Marcos Freire 1 e 2). */
export function isHandDeliveryMetroArea(a: AreaAddress | null | undefined): boolean {
  if (!a || !isSergipe(a)) return false;
  const city = norm(a.city).replace(/^n\.? ?s(ra)?\.? /, "nossa senhora ");
  if (city === "barra dos coqueiros") return true;
  if (city === "nossa senhora do socorro" || city === "socorro") return isMarcosFreire12(a.neighborhood);
  return false;
}

/** Aracaju/SE, tolerante a acentos, maiúsculas e espaços. Se houver CEP, ele precisa ser de Aracaju (49000-000 a 49099-999). */
export function isHandDeliveryAracaju(a: AreaAddress | null | undefined): boolean {
  if (!a) return false;
  if (norm(a.city) !== "aracaju") return false;
  if (!isSergipe(a)) return false;
  const cep = (a.cep ?? "").replace(/\D/g, "");
  if (cep.length === 8 && !cep.startsWith("490")) return false;
  return true;
}

/** Área atendida pela Entrega em mãos (Aracaju + Barra dos Coqueiros + Marcos Freire 1/2). */
export function isHandDeliveryArea(a: AreaAddress | null | undefined): boolean {
  return isHandDeliveryAracaju(a) || isHandDeliveryMetroArea(a);
}

/** Taxa da Entrega em mãos pelo endereço: R$15 Aracaju, R$25 Barra/Marcos Freire; null fora da área. */
export function handDeliveryFeeCents(a: AreaAddress | null | undefined): number | null {
  if (isHandDeliveryAracaju(a)) return HAND_DELIVERY_FEE_ARACAJU_CENTS;
  if (isHandDeliveryMetroArea(a)) return HAND_DELIVERY_FEE_METRO_CENTS;
  return null;
}

export function recordedHandDeliveryFeeCents(a: AreaAddress & { group_shipping_cents?: number | null; notes?: string | null }): number {
  if (a.group_shipping_cents != null && a.group_shipping_cents > 0) return a.group_shipping_cents;
  const recorded = a.notes?.match(/taxa(?: de)?\s+(?:R\$\s*)([\d]+(?:[.,]\d{2})?)/i)?.[1];
  if (recorded) return Math.round(Number(recorded.replace(",", ".")) * 100);
  return handDeliveryFeeCents(a) ?? HAND_DELIVERY_FEE_ARACAJU_CENTS;
}

export type HandDeliveryFeeStatus = "pending" | "confirmed";

/** "paid" de fluxos antigos conta como pago. */
export function isHandDeliveryFeePaid(status: string | null | undefined): boolean {
  return status === "confirmed" || status === "paid";
}

export const HAND_DELIVERY_FEE_LABELS = {
  pending: "Aguardando confirmação",
  paid: "Pago",
} as const;

export function handDeliveryFeeLabel(status: string | null | undefined): string {
  return isHandDeliveryFeePaid(status) ? HAND_DELIVERY_FEE_LABELS.paid : HAND_DELIVERY_FEE_LABELS.pending;
}

/** CEP de Aracaju (49000-000 a 49099-999): Correios desabilitado, só retirada/entrega em mãos ou Pilha. */
export function isAracajuCep(cep: string | null | undefined): boolean {
  const d = (cep ?? "").replace(/\D/g, "");
  return d.length === 8 && d.startsWith("490");
}
export const ARACAJU_NO_CORREIOS_MESSAGE =
  "Para endereços de Aracaju o envio pelos Correios não está disponível. Escolha retirada, entrega em mãos ou Pilha de cartas.";
