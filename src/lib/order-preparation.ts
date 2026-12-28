import { localParts, PREPARATION_48H_END, PREPARATION_48H_START } from "./scheduling";

export const ORDER_PREPARATION_NOTICE = "Pedidos feitos de 24/12/2026 a 16/01/2027: prazo de separação de 48h úteis. Após esse período, novos pedidos voltam ao prazo de 24h úteis.";

/** The preparation period is based on the order date, not its pickup date. */
export function orderPreparationHours(orderedAt: Date = new Date()): 24 | 48 {
  const day = localParts(orderedAt.toISOString()).ymd;
  return day >= PREPARATION_48H_START && day <= PREPARATION_48H_END ? 48 : 24;
}

export function orderPreparationNotice(orderedAt: Date = new Date()): string {
  return orderPreparationHours(orderedAt) === 48 ? ORDER_PREPARATION_NOTICE : "Prazo de separação dos pedidos: 24h úteis.";
}
