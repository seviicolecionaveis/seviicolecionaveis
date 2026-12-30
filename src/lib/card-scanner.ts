import { z } from "zod";
import type { Condition, Finish } from "@/data/cards";

/** Same finishes and conditions offered in Gerenciar cartas (the card_finish / card_condition enums). */
export const SCANNER_FINISHES = ["Normal", "Reverse Foil", "Foil", "Pokebola", "Masterball", "Rocket", "Energia", "Promo", "Ímã", "Shattered Holo", "Illustration Rare", "Ultra Rara", "Black Star Promo", "Double Rare", "Liga"] as const satisfies readonly Finish[];
export const SCANNER_CONDITIONS = ["M", "NM", "SP", "MP", "HP", "D"] as const satisfies readonly Condition[];

export const scannerDefaultsSchema = z.object({
  language: z.enum(["Português", "Inglês", "Japonês"]),
  finish: z.enum(SCANNER_FINISHES),
  condition: z.enum(SCANNER_CONDITIONS),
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
  const total = (v: string) => { const t = v.split("/")[1]?.trim() ?? ""; return /^\d+$/.test(t) ? Number(t) : null; };
  const sameTotal = total(candidate.card_number) !== null && total(candidate.card_number) === total(reading.number);
  // A number alone is never enough: it needs the collection, or the exact name plus the printed set total.
  return { score: (number ? 40 : 0) + (collection ? 40 : 0) + (exactName ? 20 : 0), certain: number && (collection || (!col && exactName && sameTotal)) };
}
export const SCANNER_MODES = ["auto", "local", "ai"] as const;
export type ScannerMode = (typeof SCANNER_MODES)[number];
export const SCANNER_MODE_LABEL: Record<ScannerMode, string> = { auto: "Auto (OCR → IA)", local: "Apenas Local/OCR", ai: "Sempre IA" };
/** AI is only the fallback: no valid local number, or no unambiguous catalog match for it. */
export function scannerNeedsAi(mode: ScannerMode, local: { number: string; selectedId: string | null } | null) {
  if (mode === "ai") return true;
  if (mode === "local") return false;
  return !local?.number || !local.selectedId;
}
const OCR_NUMBER = /(?:^|[^A-Za-z0-9])([A-Z]{0,3}\d{1,3})\s?\/\s?([A-Z]{0,3}\d{2,3})(?![A-Za-z0-9])/;
const OCR_LANGUAGE = /^(PT|EN|ES|IT|FR|DE|JP)(?=\d)/;
/** Reads "045/165" (and the set code when printed as "MEG PT 045/165") from local OCR text. A number without its printed total is not valid. */
export function parseScannerOcr(text: string): { number: string; setCode: string } | null {
  const match = OCR_NUMBER.exec(text);
  if (!match?.[1] || !match[2]) return null;
  const number = match[1].replace(OCR_LANGUAGE, "");
  const before = text.slice(0, match.index + 1) + (number === match[1] ? "" : ` ${match[1].slice(0, 2)}`);
  const code = /(?:^|[^A-Za-z0-9])([A-Z][A-Z0-9]{2,3})\s+(?:PT|EN|ES|IT|FR|DE|JP)\s*$/.exec(before);
  return { number: `${number}/${match[2]}`, setCode: code?.[1] ?? "" };
}
/** Stored forms of one printed number: as read, without leading zeros and padded to three digits. */
export function scannerNumberVariants(value: string) {
  const n = (value.split("/")[0] ?? "").trim().replace(/[^A-Za-z0-9]/g, "");
  if (!n) return [];
  return Array.from(new Set(/^\d+$/.test(n) ? [n, String(Number(n)), n.padStart(3, "0")] : [n]));
}
/** Local resolution by printed number: needs the set code or the printed total, and one single card identity in the locked language. */
export function resolveScannerNumber(rows: ScannerCandidate[], ocr: { number: string; setCode: string }, defaults: ScannerDefaults) {
  const total = (v: string) => { const t = v.split("/")[1]?.trim() ?? ""; return t ? scannerNumber(t) : ""; };
  const code = scannerNormalize(ocr.setCode), wantedTotal = total(ocr.number);
  const hits = rows.filter((c) => scannerNumber(c.card_number) === scannerNumber(ocr.number));
  const strong = (c: ScannerCandidate) => code ? scannerNormalize(c.collection.split(" - ")[0] ?? "") === code : !!wantedTotal && total(c.card_number) === wantedTotal;
  const score = (c: ScannerCandidate) => (strong(c) ? 100 : 0) + (c.language === defaults.language ? 8 : 0) + (c.finish === defaults.finish ? 4 : 0) + (c.condition === defaults.condition ? 2 : 0);
  const ranked = [...hits].sort((a, b) => score(b) - score(a));
  const certain = ranked.filter(strong), inLanguage = certain.filter((c) => c.language === defaults.language);
  const pool = inLanguage.length ? inLanguage : certain;
  const identities = new Set(pool.map((c) => `${c.name}|${c.collection}|${c.card_number}|${c.liga_subcategory ?? ""}`));
  return { candidates: ranked.slice(0, 12), selectedId: identities.size === 1 ? pool[0]?.id ?? null : null };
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
  const moving = !state.previous || frameDifference(state.previous, frame) > 6 || (!!state.anchor && frameDifference(state.anchor, frame) > 10);
  if (moving) return { state: { previous: frame, anchor: frame, since: now, captured: null }, capture: false };
  const varied = Math.max(...frame) - Math.min(...frame) > 35;
  if (varied && state.since !== null && now - state.since >= 600) return { state: { ...state, previous: frame, captured: frame }, capture: true };
  return { state: { ...state, previous: frame }, capture: false };
}
