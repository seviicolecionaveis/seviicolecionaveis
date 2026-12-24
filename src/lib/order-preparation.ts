import { localParts } from "./scheduling";

export const ORDER_PREPARATION_NOTICE = "Separação dos pedidos: a partir do próximo dia útil, com prazo final até 16 de janeiro de 2027.";

/** Temporary store notice, through the last day in Fortaleza; never changes bookings. */
export function orderPreparationNotice(now: Date = new Date()): string | null {
  const day = localParts(now.toISOString()).ymd;
  return day >= "2026-12-24" && day <= "2027-01-16" ? ORDER_PREPARATION_NOTICE : null;
}
