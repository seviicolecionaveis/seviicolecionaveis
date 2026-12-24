/** Availability applies only to new choices; historical labels remain unchanged. */
export const ACTIVE_PICKUP_POINTS = ["aruana"] as const;
export const ACTIVE_PICKUP_LABEL = "Vista Aruana — Rua Josepha Andrade Irmã Fontes, 600";

export function validatePickupPoint(point: string | null | undefined): string | null {
  if (point === "aruana") return null;
  return point === "aeroporto"
    ? "A retirada no Palm Ville (Aeroporto) está desativada. Escolha Vista Aruana."
    : "Escolha o local da retirada: Vista Aruana.";
}

/** Checks new choices without rewriting historical order notes. */
export function validatePickupNotes(notes: string | null | undefined): string | null {
  if (/aeroporto|palm ville/i.test(notes ?? "")) return validatePickupPoint("aeroporto");
  if (/aruana/i.test(notes ?? "")) return validatePickupPoint("aruana");
  return null;
}
