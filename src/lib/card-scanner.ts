import { z } from "zod";

export const scannerDefaultsSchema = z.object({
  language: z.enum(["Português", "Inglês", "Japonês"]),
  finish: z.enum(["Normal", "Foil", "Reverse Foil", "Promo"]),
  condition: z.enum(["NM", "SP", "MP", "HP"]),
  price: z.number().int().min(0).max(100_000_000).nullable(),
});
export type ScannerDefaults = z.infer<typeof scannerDefaultsSchema>;
export const scannerRowSchema = z.object({
  sourceId: z.string().uuid().nullable(),
  name: z.string().trim().min(1).max(200),
  number: z.string().trim().min(1).max(40),
  collection: z.string().trim().min(1).max(200),
  category: z.enum(["Pokémon", "Treinador", "Energia"]),
  image: z.string().max(1000).refine((s) => !s || /^https:\/\//.test(s)),
  quantity: z.number().int().min(1).max(10000),
  defaults: scannerDefaultsSchema,
});
export type ScannerRow = z.infer<typeof scannerRowSchema>;
export const scannerBatchSchema = z.object({
  batchId: z.string().uuid(), rows: z.array(scannerRowSchema).min(1).max(500),
});
export function scannerNormalize(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9\u3040-\u30ff\u3400-\u9fff]/g, "");
}
export function scannerNumber(value: string) {
  const n = value.split("/")[0]?.trim() ?? "";
  return /^\d+$/.test(n) ? String(Number(n)) : scannerNormalize(n);
}
export function scannerPrice(value: string): number | null {
  if (!value.trim()) return null;
  const normalized = value.trim().replace(",", ".");
  if (!/^\d+(\.\d{1,2})?$/.test(normalized)) throw new Error("Informe um preço válido com até duas casas decimais.");
  return Math.round(Number(normalized) * 100);
}
export interface ScannerCandidate {
  id: string; name: string; card_number: string; collection: string; image: string;
  language: string; finish: string; condition: string; category: string;
  base_price_cents: number | null; stock: number; liga_subcategory: string | null;
}
export function scannerMatch(candidate: ScannerCandidate, reading: { name: string; number: string; collection: string }) {
  const name = scannerNormalize(reading.name), col = scannerNormalize(reading.collection);
  const number = !!reading.number && scannerNumber(candidate.card_number) === scannerNumber(reading.number);
  const collection = !!col && (scannerNormalize(candidate.collection) === col || scannerNormalize(candidate.collection.split(" - ")[0] ?? "") === scannerNormalize(reading.collection.split(" - ")[0] ?? ""));
  const exactName = !!name && scannerNormalize(candidate.name) === name;
  // A number alone is never enough to select a product automatically.
  return { score: (number ? 40 : 0) + (collection ? 40 : 0) + (exactName ? 20 : 0), certain: number && collection };
}
export type StabilityState = { previous: number[] | null; anchor: number[] | null; since: number | null; captured: number[] | null };
export function emptyStability(): StabilityState { return { previous: null, anchor: null, since: null, captured: null }; }
export function frameDifference(a: number[], b: number[]) {
  if (!a.length || a.length !== b.length) return Infinity;
  return a.reduce((sum, n, i) => sum + Math.abs(n - (b[i] ?? 0)), 0) / a.length;
}
/** Grayscale samples of the marked card area, not the entire camera frame. */
export function advanceStability(state: StabilityState, frame: number[], now: number): { state: StabilityState; capture: boolean } {
  if (state.captured) {
    // A real frame change arms the next card, not tiny camera noise.
    if (frameDifference(state.captured, frame) < 18) return { state: { ...state, previous: frame }, capture: false };
    return { state: { previous: frame, anchor: frame, since: now, captured: null }, capture: false };
  }
  const moving = !state.previous || frameDifference(state.previous, frame) > 3 || (!!state.anchor && frameDifference(state.anchor, frame) > 5);
  if (moving) return { state: { previous: frame, anchor: frame, since: now, captured: null }, capture: false };
  const varied = Math.max(...frame) - Math.min(...frame) > 35;
  if (varied && state.since !== null && now - state.since >= 600) return { state: { ...state, previous: frame, captured: frame }, capture: true };
  return { state: { ...state, previous: frame }, capture: false };
}
