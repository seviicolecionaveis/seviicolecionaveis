import { describe, expect, it } from "vitest";
import { describeDifferences, nameLikePattern, normalizeName, rankAlternatives, swapQuantity } from "./cart-alternatives";

const base = { collection: "MEW - 151", number: "25/165", finish: "Normal", language: "Português", condition: "NM", unitPrice: 3 };

describe("same-name alternatives", () => {
  it("matches names ignoring accents and letter case", () => {
    expect(normalizeName("POKÉMON  Center")).toBe(normalizeName("pokemon center"));
    expect(nameLikePattern("Pokémon")).toBe(nameLikePattern("Pokemon"));
  });
  it("orders by same collection, then language, then condition, then price gap", () => {
    const alts = [
      { ...base, collection: "Outra", unitPrice: 3, tag: "other-collection" },
      { ...base, language: "Inglês", tag: "other-language" },
      { ...base, condition: "MP", tag: "worse-condition" },
      { ...base, finish: "Foil", unitPrice: 9, tag: "far-price" },
      { ...base, finish: "Reverse Foil", unitPrice: 3.5, tag: "near-price" },
    ];
    expect(rankAlternatives(base, alts).map((a) => a.tag)).toEqual([
      "near-price", "far-price", "worse-condition", "other-language", "other-collection",
    ]);
  });
  it("spells out what differs from the original", () => {
    expect(describeDifferences(base, { ...base, collection: "Outra", finish: "Foil", condition: "SP", unitPrice: 5 }))
      .toEqual(["Outra coleção", "Acabamento: Foil", "Condição: SP", "+ R$ 2,00"]);
    expect(describeDifferences(base, { ...base, language: "Inglês", unitPrice: 2 }))
      .toEqual(["Idioma: Inglês", "R$ 1,00 mais barata"]);
  });
  it("keeps the wanted quantity up to the option's stock", () => {
    expect(swapQuantity(3, 5)).toEqual({ quantity: 3, reduced: false });
    expect(swapQuantity(3, 2)).toEqual({ quantity: 2, reduced: true });
  });
});
