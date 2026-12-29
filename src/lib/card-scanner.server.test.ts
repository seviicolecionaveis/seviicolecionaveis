import { describe, expect, it } from "vitest";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { findScannerCards } from "./card-scanner.server";
const defaults = { language: "Inglês" as const, finish:"Foil" as const, condition:"NM" as const,price:null };
const card = {id:"id1",name:"Pikachu",card_number:"001/100",collection:"TEST - Test Set",image:"",language:"Inglês",finish:"Foil",condition:"NM",category:"Pokémon",base_price_cents:50,stock:2,liga_subcategory:null};
function db(pages: unknown[][]) {
 const urls: URL[]=[];
 const client = createClient<Database>("https://example.invalid","fixture-not-a-real-key",{global:{fetch:async (input) => {
  urls.push(new URL(String(input)));return new Response(JSON.stringify(pages.shift() ?? []),{status:200,headers:{"Content-Type":"application/json"}});
 }}});
 return {client,urls};
}
describe("Scanner catalog-first bounded lookup",()=>{
 it("uses number/collection in the database query, not the entire catalog or OCR name",async ()=>{
  const f=db([[card]]);const r=await findScannerCards(f.client,{name:"Pikach",number:"001/100",collection:"TEST",confidence:.95},defaults);
  expect(r.selectedId).toBe("id1");expect(f.urls[0]?.searchParams.get("or")).toContain("card_number");expect(f.urls[0]?.searchParams.get("collection")).toBe("ilike.%TEST%");expect(f.urls[0]?.searchParams.has("name")).toBe(false);expect(f.urls[0]?.searchParams.get("limit")).toBe("60");
 });
 it("requires explicit selection when the same number belongs to different Liga subtypes",async ()=>{
  const f=db([[card,{...card,id:"id2",liga_subcategory:"Foil"}]]);const r=await findScannerCards(f.client,{name:"Pikachu",number:"001/100",collection:"TEST",confidence:1},defaults);expect(r.selectedId).toBeNull();
 });
 it("offers approximate-name matches for review when OCR number fails",async ()=>{
  const f=db([[],[],[card]]);const r=await findScannerCards(f.client,{name:"Pikach",number:"999",collection:"UNKNOWN",confidence:.9},defaults);expect(r.candidates.length).toBe(1);expect(r.selectedId).toBeNull();expect(f.urls[2]?.searchParams.get("name")).toBe("ilike.%Pikach%");
 });
 it("keeps the number filter when recovering an unread collection and requires review for contradictory codes",async ()=>{
  const f=db([[],[card]]);const r=await findScannerCards(f.client,{name:"Pikachu",number:"001/100",collection:"UNKNOWN",confidence:.9},defaults);
  expect(f.urls[1]?.searchParams.get("or")).toContain("card_number");expect(f.urls[1]?.searchParams.has("collection")).toBe(false);expect(r.candidates[0]?.id).toBe("id1");expect(r.selectedId).toBeNull();
 });
 it("selects an unambiguous name and printed total when there is no collection code",async ()=>{
  const f=db([[card]]);const r=await findScannerCards(f.client,{name:"Pikachu",number:"001/100",collection:"",confidence:.9},defaults);expect(r.selectedId).toBe("id1");
 });
 it("does not bind a low-confidence reading automatically",async ()=>{const f=db([[card]]);const r=await findScannerCards(f.client,{name:"Pikachu",number:"001/100",collection:"TEST",confidence:.4},defaults);expect(r.selectedId).toBeNull();});
});
