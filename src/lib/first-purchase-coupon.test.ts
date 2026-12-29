import { describe, expect, it } from "vitest";
import {
  FIRST_PURCHASE_MAX_DISCOUNT_CENTS,
  firstPurchaseCouponBaseCents,
  firstPurchaseDiscountCents,
  firstPurchaseEligibleSubtotalCents,
} from "./first-purchase-coupon";

const item = (cardId: string, unitPrice: number, quantity = 1) => ({ cardId, unitPrice, quantity });

describe("cupom de primeira compra", () => {
  it("calcula o desconto apenas sobre cartas e acessórios em um carrinho misto", () => {
    const items = [
      item("11111111-1111-4111-8111-111111111111", 100),
      item("accessory:22222222-2222-4222-8222-222222222222", 50),
      item("sealed:33333333-3333-4333-8333-333333333333", 200),
      item("videogame:44444444-4444-4444-8444-444444444444", 30),
      item("panel:55555555-5555-4555-8555-555555555555", 40),
    ];
    expect(firstPurchaseEligibleSubtotalCents(items)).toBe(15000);
    expect(firstPurchaseDiscountCents(firstPurchaseCouponBaseCents(items))).toBe(1500);
  });

  it("não dá desconto quando o carrinho tem somente produtos lacrados", () => {
    const items = [item("sealed:33333333-3333-4333-8333-333333333333", 200, 2)];
    expect(firstPurchaseCouponBaseCents(items)).toBe(0);
    expect(firstPurchaseDiscountCents(firstPurchaseCouponBaseCents(items))).toBe(0);
  });

  it("mantém combos e cartas sem desconto fora da base do cupom", () => {
    const items = [
      item("11111111-1111-4111-8111-111111111111", 100),
      item("accessory:22222222-2222-4222-8222-222222222222", 50),
      item("sealed:33333333-3333-4333-8333-333333333333", 200),
    ];
    expect(firstPurchaseCouponBaseCents(items, 10000, 0)).toBe(5000);
  });

  it("respeita o teto de R$ 20,00", () => {
    expect(firstPurchaseDiscountCents(30000)).toBe(FIRST_PURCHASE_MAX_DISCOUNT_CENTS);
  });
});
