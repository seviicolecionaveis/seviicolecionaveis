import { describe, expect, it } from "vitest";
import { orderPreparationNotice, ORDER_PREPARATION_NOTICE } from "./order-preparation";

describe("temporary preparation deadline", () => {
  it("announces preparation, not a suspension", () => {
    expect(orderPreparationNotice(new Date("2026-12-24T17:00:00Z"))).toBe(ORDER_PREPARATION_NOTICE);
    expect(ORDER_PREPARATION_NOTICE).toContain("a partir do próximo dia útil");
    expect(ORDER_PREPARATION_NOTICE).toContain("16 de janeiro de 2027");
  });
  it("includes all of January 16 in Fortaleza", () => {
    expect(orderPreparationNotice(new Date("2027-01-17T02:59:59Z"))).toBe(ORDER_PREPARATION_NOTICE);
  });
  it("expires after January 16", () => {
    expect(orderPreparationNotice(new Date("2027-01-17T03:00:00Z"))).toBeNull();
  });
});
