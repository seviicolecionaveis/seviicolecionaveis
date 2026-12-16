import { describe, expect, it } from "vitest";
import { applyCartCheck, assertCartPrices, type CheckableCartItem } from "./cart-stock";

const line = (over: Partial<CheckableCartItem> = {}): CheckableCartItem => ({
  id: "a", quantity: 3, unitPrice: 3, maxStock: 5, ...over,
});

describe("cart revalidation", () => {
  it("keeps a sold-out item in the cart as unavailable instead of dropping it", () => {
    const r = applyCartCheck([line()], [{ id: "a", available: 0, priceCents: 300, stockKey: "k" }]);
    expect(r.items).toHaveLength(1);
    expect(r.items[0]).toMatchObject({ unavailable: true, wantedQty: 3, acked: false });
    expect(r.changes).toEqual([{ kind: "soldout", id: "a", from: 3, to: 0 }]);
  });
  it("reports a sold-out item only as sold out even when its price also changed", () => {
    const r = applyCartCheck([line()], [{ id: "a", available: 0, priceCents: 350, stockKey: "k" }]);
    expect(r.changes).toEqual([{ kind: "soldout", id: "a", from: 3, to: 0 }]);
    expect(r.items[0]?.priceNotice).toBeUndefined();
  });
  it("reduces 3 requested to the 1 left and records the notice", () => {
    const r = applyCartCheck([line()], [{ id: "a", available: 1, priceCents: 300, stockKey: "k" }]);
    expect(r.items[0]).toMatchObject({ quantity: 1, maxStock: 1, qtyNotice: { from: 3, to: 1 } });
  });
  it("moves the price to the current one and keeps the old value for the notice", () => {
    const r = applyCartCheck([line()], [{ id: "a", available: 5, priceCents: 350, stockKey: "k" }]);
    expect(r.items[0]).toMatchObject({ unitPrice: 3.5, priceNotice: { from: 300, to: 350 } });
    expect(r.changes).toEqual([{ kind: "price", id: "a", from: 300, to: 350 }]);
  });
  it("does not put a restocked item back in the total by itself", () => {
    const sold = applyCartCheck([line()], [{ id: "a", available: 0, priceCents: 300, stockKey: "k" }]).items;
    const r = applyCartCheck(sold, [{ id: "a", available: 4, priceCents: 300, stockKey: "k" }]);
    expect(r.items[0]).toMatchObject({ unavailable: true, backInStock: 4 });
    expect(r.changes).toEqual([]);
  });
  it("shares one stock between two lines of the same product", () => {
    const r = applyCartCheck(
      [line({ id: "a", quantity: 2 }), line({ id: "b", quantity: 2 })],
      [{ id: "a", available: 3, priceCents: 300, stockKey: "k" }, { id: "b", available: 3, priceCents: 300, stockKey: "k" }],
    );
    expect(r.items.map((i) => i.quantity)).toEqual([2, 1]);
  });
  it("leaves the cart untouched when nothing changed or a line was not checked", () => {
    const items = [line({ maxStock: 5 })];
    expect(applyCartCheck(items, [{ id: "a", available: 5, priceCents: 300, stockKey: "k" }]).items).toBe(items);
    expect(applyCartCheck(items, []).items).toBe(items);
  });
});

describe("payment price protection", () => {
  it("blocks a price that changed from 3.00 to 3.50 before creating a charge", () => {
    expect(() => assertCartPrices([{ name: "Pikachu", unitPrice: 3 }], [{ unitPrice: 3.5 }]))
      .toThrow('O preço de "Pikachu" mudou de R$ 3,00 para R$ 3,50');
  });
  it("blocks a tampered amount and lets the shown current amount through", () => {
    expect(() => assertCartPrices([{ name: "Pikachu", unitPrice: 0.01 }], [{ unitPrice: 3.5 }])).toThrow();
    expect(() => assertCartPrices([{ name: "Pikachu", unitPrice: 3.5 }], [{ unitPrice: 3.5 }])).not.toThrow();
  });
});
