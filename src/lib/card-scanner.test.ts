import { describe, expect, it } from "vitest";
import { advanceStability, emptyStability, scannerBatchSchema, scannerMatch, scannerNumber, scannerPrice, type ScannerCandidate } from "./card-scanner";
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
