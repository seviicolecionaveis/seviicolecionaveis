import { describe, expect, it } from "vitest";
import { isEventDayClosed, type PickupEvent } from "./events";
import { isSlotBookable, minLeadHours, minLeadMs, toIso, validateSchedule } from "./scheduling";

/** Segunda 28/12/2026, 16h (Fortaleza) — dentro da janela de separação em 48h úteis. */
const INSIDE_WINDOW = new Date("2026-12-28T19:00:00Z");
/** Domingo 17/01/2027, 00h (Fortaleza) — primeiro dia fora da janela. */
const AFTER_WINDOW = new Date("2027-01-17T03:00:00Z");

describe("booking lead time follows the preparation period", () => {
  it("asks 48h while orders take 48h úteis to prepare", () => {
    expect(minLeadHours(new Date("2026-12-24T03:00:00Z"))).toBe(48);
    expect(minLeadHours(INSIDE_WINDOW)).toBe(48);
    expect(minLeadHours(new Date("2027-01-17T02:59:59Z"))).toBe(48);
    expect(minLeadMs(INSIDE_WINDOW)).toBe(48 * 3_600_000);
  });

  it("asks 24h before December 24 and from January 17", () => {
    expect(minLeadHours(new Date("2026-12-24T02:59:59Z"))).toBe(24);
    expect(minLeadHours(AFTER_WINDOW)).toBe(24);
    expect(minLeadMs(AFTER_WINDOW)).toBe(24 * 3_600_000);
  });

  it("refuses a pickup slot 30h ahead while the 48h period is on", () => {
    const at = toIso("2026-12-30", "14:00"); // quarta 30/12, 30h depois de INSIDE_WINDOW
    expect(validateSchedule("pickup", at, INSIDE_WINDOW)).not.toBeNull();
    expect(isSlotBookable("pickup", at, INSIDE_WINDOW)).toBe(false);
  });

  it("still accepts a pickup slot more than 48h ahead while the 48h period is on", () => {
    const at = toIso("2027-01-04", "14:00"); // segunda 04/01, mais de 48h depois
    expect(validateSchedule("pickup", at, INSIDE_WINDOW)).toBeNull();
    expect(isSlotBookable("pickup", at, INSIDE_WINDOW)).toBe(true);
  });

  it("accepts a pickup slot 38h ahead once the period is over", () => {
    const at = toIso("2027-01-18", "14:00"); // segunda 18/01, 38h depois de AFTER_WINDOW
    expect(validateSchedule("pickup", at, AFTER_WINDOW)).toBeNull();
    expect(isSlotBookable("pickup", at, AFTER_WINDOW)).toBe(true);
  });

  it("closes an event day 48h ahead while the period is on, 24h after", () => {
    const inside: PickupEvent = {
      id: "e1", name: "Evento", description: null,
      start_date: "2026-12-30", end_date: "2026-12-30",
      start_time: "14:00", end_time: "18:00", per_day_times: null, active: true,
    };
    // 30h antes do início do dia: fecha durante a janela de 48h.
    expect(isEventDayClosed(inside, "2026-12-30", INSIDE_WINDOW)).toBe(true);

    const after: PickupEvent = {
      id: "e2", name: "Evento", description: null,
      start_date: "2027-01-18", end_date: "2027-01-18",
      start_time: "14:00", end_time: "18:00", per_day_times: null, active: true,
    };
    // 38h antes do início do dia: continua aberto fora da janela.
    expect(isEventDayClosed(after, "2027-01-18", AFTER_WINDOW)).toBe(false);
  });
});
