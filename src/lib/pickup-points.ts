import { localParts } from "./scheduling";

export const PICKUP_LABELS = {
  aruana: "Vista Aruana — Rua Josepha Andrade Irmã Fontes, 600",
  aeroporto: "Aeroporto — Av. Silvério Leite Fontes, 1128, Palm Ville Residence",
} as const;

/** Evaluate per request/render, never freeze availability at server startup. */
export function activePickupPoints(now: Date = new Date()): (keyof typeof PICKUP_LABELS)[] {
  const day = localParts(now.toISOString()).ymd;
  return day >= "2026-12-24" && day <= "2027-01-16" ? ["aruana"] : ["aruana", "aeroporto"];
}

/** Availability applies only to new choices; historical labels remain unchanged. */
export function validatePickupPoint(point: string | null | undefined, now: Date = new Date()): string | null {
  if (activePickupPoints(now).some((id) => id === point)) return null;
  return point === "aeroporto"
    ? "A retirada no Palm Ville (Aeroporto) está desativada até 16/01/2027. Escolha Vista Aruana."
    : "Escolha um dos locais disponíveis para retirada.";
}

/** Checks new choices without rewriting historical order notes. */
export function validatePickupNotes(notes: string | null | undefined, now: Date = new Date()): string | null {
  if (/aeroporto|palm ville/i.test(notes ?? "")) return validatePickupPoint("aeroporto", now);
  if (/aruana/i.test(notes ?? "")) return validatePickupPoint("aruana", now);
  return null;
}
