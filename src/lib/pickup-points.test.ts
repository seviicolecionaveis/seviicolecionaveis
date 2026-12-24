import { describe, expect, it } from "vitest";
import { ACTIVE_PICKUP_POINTS, validatePickupPoint, validatePickupNotes } from "./pickup-points";

describe("pickup point availability", () => {
  it("offers only Vista Aruana for new choices", () => {
    expect(ACTIVE_PICKUP_POINTS).toEqual(["aruana"]);
    expect(validatePickupPoint("aruana")).toBeNull();
  });
  it("rejects old Palm Ville choices", () => {
    expect(validatePickupPoint("aeroporto")).not.toBeNull();
    expect(validatePickupNotes("Retirada em mãos: Aeroporto — Palm Ville")).not.toBeNull();
  });
  it("accepts Vista Aruana in payment and group notes", () => {
    expect(validatePickupNotes("Retirada em mãos: Vista Aruana — Rua Josepha Andrade Irmã Fontes, 600")).toBeNull();
  });
  it("requires a valid pickup point", () => {
    expect(validatePickupPoint(null)).not.toBeNull();
    expect(validatePickupPoint("outro")).not.toBeNull();
  });
});
