import { describe, expect, it } from "vitest";
import { orderPreparationHours, orderPreparationNotice, ORDER_PREPARATION_NOTICE } from "./order-preparation";

describe("preparation deadline by order date", () => {
  it("uses 48 business hours from December 24", () => {
    expect(orderPreparationHours(new Date("2026-12-24T03:00:00Z"))).toBe(48);
    expect(orderPreparationNotice(new Date("2026-12-24T17:00:00Z"))).toBe(ORDER_PREPARATION_NOTICE);
  });
  it("includes all of January 16 in Fortaleza", () => {
    expect(orderPreparationHours(new Date("2027-01-17T02:59:59Z"))).toBe(48);
  });
  it("returns to 24 business hours for orders from January 17", () => {
    expect(orderPreparationHours(new Date("2027-01-17T03:00:00Z"))).toBe(24);
    expect(orderPreparationNotice(new Date("2027-01-17T03:00:00Z"))).toBe("Prazo de separação dos pedidos: 24h úteis.");
  });
  it("preserves the normal deadline for orders before December 24", () => {
    expect(orderPreparationHours(new Date("2026-12-24T02:59:59Z"))).toBe(24);
  });
});
