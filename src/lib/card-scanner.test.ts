import { describe, expect, it } from "vitest";
import { parseScannerOcr, resolveScannerNumber, scannerNeedsAi, scannerNumberVariants, advanceStability, emptyStability, scannerBatchSchema, scannerMatch, scannerNumber, scannerPrice, type ScannerCandidate } from "./card-scanner";
const a = Array.from({ length: 64 }, (_, i) => i % 2 ? 200 : 50);
const b = a.map((n) => n + 30);
const defaults = { language: "Português" as const, finish: "Foil" as const, condition: "NM" as const, price: null };
const candidate: ScannerCandidate = { id: "00000000-0000-4000-8000-000000000001", name: "Pikachu", card_number: "001/100", collection: "TEST - Coleção", image: "", category: "Pokémon", language: "Português", finish: "Normal", condition: "NM", base_price_cents: 50, stock: 3, liga_subcategory: null };
describe("Scanner batch rules", () => {
  it("reads Brazilian prices without rounding decimal mistakes", () => { expect(scannerPrice("0,50")).toBe(50); expect(scannerPrice("1.00")).toBe(100); expect(scannerPrice("")).toBeNull(); expect(() => scannerPrice("1,999")).toThrow(); expect(() => scannerPrice("-1")).toThrow(); });
  it("recognizes the numerator without confusing collection totals", () => { expect(scannerNumber("045/165")).toBe("45"); expect(scannerNumber("45/100")).toBe("45"); expect(scannerNumber("TG01/TG30")).toBe("tg01"); });
  it("does not bind a number alone to another collection", () => { expect(scannerMatch(candidate, { name: "Pikachu", number: "001/100", collection: "OTHER" }).certain).toBe(false); });
  it("accepts the correct number and collection code, also with localized set names", () => { expect(scannerMatch(candidate, { name: "Pikachu", number: "1", collection: "TEST - Other language" }).certain).toBe(true); });
  it("captures only after 0.6 second of stability", () => { let r = advanceStability(emptyStability(), a, 0); r = advanceStability(r.state,a,599); expect(r.capture).toBe(false); r=advanceStability(r.state,a,600); expect(r.capture).toBe(true); });
  it("does not repeatedly capture a stationary card", () => { let r=advanceStability(emptyStability(),a,0); r=advanceStability(r.state,a,600); r=advanceStability(r.state,a,3000); expect(r.capture).toBe(false); });
  it("rearms after the card changes and waits for the new card to stabilize", () => { let r=advanceStability(emptyStability(),a,0); r=advanceStability(r.state,a,600); r=advanceStability(r.state,b,700); expect(r.capture).toBe(false); r=advanceStability(r.state,b,1299); expect(r.capture).toBe(false); r=advanceStability(r.state,b,1300); expect(r.capture).toBe(true); });
  it("does not capture a blank station", () => { let r=advanceStability(emptyStability(),Array(64).fill(80),0); r=advanceStability(r.state,Array(64).fill(80),1000); expect(r.capture).toBe(false); });
  it("does not mistake small camera noise for a new card", () => { let r=advanceStability(emptyStability(),a,0); r=advanceStability(r.state,a,600); r=advanceStability(r.state,a.map((n) => n+2),1000); expect(r.capture).toBe(false); });
  it("resets stability on movement", () => { let r=advanceStability(emptyStability(),a,0); r=advanceStability(r.state,b,400); r=advanceStability(r.state,b,600); expect(r.capture).toBe(false); });
  it("requires reviewed valid stock inputs and caps a confirmation at 500 rows", () => { const row = { sourceId: candidate.id, name:"Pikachu",number:"001/100",collection:"TEST",category:"Pokémon",image:"",quantity:2,defaults }; const batchId = candidate.id; expect(scannerBatchSchema.parse({batchId,rows:[row]}).rows[0]?.defaults).toEqual(defaults); expect(() => scannerBatchSchema.parse({batchId,rows:[{...row,quantity:0}]})).toThrow(); expect(() => scannerBatchSchema.parse({batchId,rows:Array(501).fill(row)})).toThrow(); });
});
describe("Scanner site attributes and capture start", () => {
  const row = { sourceId: candidate.id, name: "Pikachu", number: "001/100", collection: "TEST", category: "Pokémon", image: "", quantity: 1 };
  it("accepts every finish and condition registered on the site", () => {
    for (const finish of ["Normal", "Reverse Foil", "Foil", "Pokebola", "Masterball", "Rocket", "Energia", "Promo", "Ímã", "Shattered Holo", "Illustration Rare", "Ultra Rara", "Black Star Promo", "Double Rare", "Liga"])
      for (const condition of ["M", "NM", "SP", "MP", "HP", "D"])
        expect(scannerBatchSchema.parse({ batchId: candidate.id, rows: [{ ...row, defaults: { ...defaults, finish, condition } }] }).rows[0]?.defaults).toMatchObject({ finish, condition });
    expect(() => scannerBatchSchema.parse({ batchId: candidate.id, rows: [{ ...row, defaults: { ...defaults, finish: "Holo" } }] })).toThrow();
  });
  it("captures a card that is already in place when automatic capture starts", () => { let r = advanceStability(emptyStability(), a, 0); r = advanceStability(r.state, a, 600); expect(r.capture).toBe(true); });
  it("tolerates ordinary webcam noise while waiting for stability", () => { let r = advanceStability(emptyStability(), a, 0); r = advanceStability(r.state, a.map((n) => n + 4), 300); r = advanceStability(r.state, a, 600); expect(r.capture).toBe(true); });
  it("binds by exact name and printed total when the collection code was not read", () => {
    expect(scannerMatch(candidate, { name: "Pikachu", number: "001/100", collection: "" }).certain).toBe(true);
    expect(scannerMatch(candidate, { name: "Pikachu", number: "001/120", collection: "" }).certain).toBe(false);
    expect(scannerMatch(candidate, { name: "Raichu", number: "001/100", collection: "" }).certain).toBe(false);
  });
});
describe("Scanner local reading before AI", () => {
  const pt = { ...candidate, card_number: "045/165", collection: "MEG - Mega Evolução" };
  const en = { ...pt, id: "00000000-0000-4000-8000-000000000002", language: "Inglês" };
  const other = { ...pt, id: "00000000-0000-4000-8000-000000000003", name: "Eevee", collection: "MEW - 151" };
  it("calls AI only without a valid local number or without one unambiguous catalog match", () => {
    expect(scannerNeedsAi("auto", null)).toBe(true);
    expect(scannerNeedsAi("auto", { number: "045/165", selectedId: null })).toBe(true);
    expect(scannerNeedsAi("auto", { number: "045/165", selectedId: pt.id })).toBe(false);
    expect(scannerNeedsAi("local", null)).toBe(false);
    expect(scannerNeedsAi("ai", { number: "045/165", selectedId: pt.id })).toBe(true);
  });
  it("reads the printed number and set code from OCR text and rejects numbers without a total", () => {
    expect(parseScannerOcr("Illus. Someone\nG MEG PT 045/165 x")).toEqual({ number: "045/165", setCode: "MEG" });
    expect(parseScannerOcr("lw 20/149 2017 Pokemon")).toEqual({ number: "20/149", setCode: "" });
    expect(parseScannerOcr("SVI EN045/198")).toEqual({ number: "045/198", setCode: "SVI" });
    expect(parseScannerOcr("TG02/TG30")).toEqual({ number: "TG02/TG30", setCode: "" });
    expect(parseScannerOcr("2025 Pokemon / Nintendo 045")).toBeNull();
  });
  it("searches the number with and without leading zeros and only before the slash", () => {
    expect(scannerNumberVariants("045/165")).toEqual(["045", "45"]);
    expect(scannerNumberVariants("7/100")).toEqual(["7", "007"]);
    expect(scannerNumberVariants("TG02/TG30")).toEqual(["TG02"]);
  });
  it("selects one identity by set code or printed total, preferring the locked language and finish", () => {
    const foil = { ...pt, id: "00000000-0000-4000-8000-000000000004", finish: "Foil" };
    expect(resolveScannerNumber([en, pt, foil], { number: "45/165", setCode: "" }, defaults).selectedId).toBe(foil.id);
    expect(resolveScannerNumber([pt, other], { number: "045/165", setCode: "MEG" }, defaults).selectedId).toBe(pt.id);
    expect(resolveScannerNumber([en], { number: "045/165", setCode: "" }, defaults).selectedId).toBe(en.id);
  });
  it("leaves the choice open when the number is ambiguous or the total or set code differs", () => {
    expect(resolveScannerNumber([pt, other], { number: "045/165", setCode: "" }, defaults).selectedId).toBeNull();
    expect(resolveScannerNumber([pt], { number: "045/198", setCode: "" }, defaults).selectedId).toBeNull();
    expect(resolveScannerNumber([pt], { number: "045/165", setCode: "SVI" }, defaults).selectedId).toBeNull();
    expect(resolveScannerNumber([pt], { number: "046/165", setCode: "" }, defaults).candidates).toEqual([]);
  });
});
