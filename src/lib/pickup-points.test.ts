import { describe, expect, it } from "vitest";
import { activePickupPoints, validatePickupPoint, validatePickupNotes, PICKUP_LABELS } from "./pickup-points";

const during = new Date("2026-12-24T17:00:00Z");
describe("pickup point availability", () => {
  it("offers only Vista Aruana during the temporary period", () => {
    expect(activePickupPoints(during)).toEqual(["aruana"]);
    expect(validatePickupPoint("aruana", during)).toBeNull();
  });
  it("rejects new Palm Ville choices during the temporary period", () => {
    expect(validatePickupPoint("aeroporto", during)).not.toBeNull();
    expect(validatePickupNotes("Retirada em mãos: Aeroporto — Palm Ville", during)).not.toBeNull();
  });
  it("includes all of January 16 in Fortaleza", () => {
    expect(activePickupPoints(new Date("2027-01-17T02:59:59Z"))).toEqual(["aruana"]);
  });
  it("restores both locations from January 17 in Fortaleza", () => {
    const after = new Date("2027-01-17T03:00:00Z");
    expect(activePickupPoints(after)).toEqual(["aruana", "aeroporto"]);
    expect(validatePickupPoint("aeroporto", after)).toBeNull();
    expect(validatePickupNotes(`Retirada em mãos: ${PICKUP_LABELS.aeroporto}`, after)).toBeNull();
    expect(validatePickupPoint("aruana", after)).toBeNull();
  });
  it("accepts Vista Aruana in payment and group notes", () => {
    expect(validatePickupNotes(`Retirada em mãos: ${PICKUP_LABELS.aruana}`, during)).toBeNull();
  });
  it("requires a known pickup point, even after the temporary period", () => {
    for (const date of [during, new Date("2027-01-18T12:00:00Z")]) {
      expect(validatePickupPoint(null, date)).not.toBeNull();
      expect(validatePickupPoint("outro", date)).not.toBeNull();
    }
  });
});
