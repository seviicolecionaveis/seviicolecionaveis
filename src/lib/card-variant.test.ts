import { describe, expect, it } from "vitest";
import { pickCardVariant, variantCartId, variantLabel } from "./card-variant";

const normal = { id: "2", liga_subcategory: "Normal", stock: 1, event_reserved: 0, base_price_cents: 99 };
const foil = { id: "5", liga_subcategory: "Foil", stock: 2, event_reserved: 0, base_price_cents: 199 };

describe("pickCardVariant", () => {
  it("uses the chosen Liga subtype regardless of row order", () => {
    expect(pickCardVariant([foil, normal], "Normal")).toBe(normal);
    expect(pickCardVariant([normal, foil], "Foil")).toBe(foil);
    expect(pickCardVariant([normal], "Foil")).toBeUndefined();
  });

  it("without a subtype picks the cheapest in-stock row, as the storefront showed", () => {
    expect(pickCardVariant([foil, normal])).toBe(normal);
    expect(pickCardVariant([normal, foil], null)).toBe(normal);
    expect(pickCardVariant([{ ...normal, stock: 0 }, foil])).toBe(foil);
    expect(pickCardVariant([{ ...normal, stock: 1, event_reserved: 1 }, foil])).toBe(foil);
    expect(pickCardVariant([foil])).toBe(foil);
    expect(pickCardVariant([])).toBeUndefined();
  });
});

describe("variant labels and cart keys", () => {
  it("adds the subtype only for Liga rows that have one", () => {
    expect(variantLabel("Liga", "Foil")).toBe("Liga · Foil");
    expect(variantLabel("Liga", null)).toBe("Liga");
    expect(variantLabel("Foil", "Foil")).toBe("Foil");
    expect(variantCartId("c", "Liga", "Português", "NM", "Foil")).toBe("c|Liga|Português|NM|Foil");
    expect(variantCartId("c", "Foil", "Português", "NM")).toBe("c|Foil|Português|NM");
  });
});
