import { describe, expect, it } from "vitest";
import { scheduleOverrides, validateExceptionReason } from "./schedule-exceptions";

// Quarta 02/12/2026 18:20 Fortaleza
const now = new Date("2026-12-02T21:20:00Z");

describe("scheduleOverrides", () => {
  it("Entrega em mãos amanhã às 10h: 24h e horário fora", () => {
    const r = scheduleOverrides({ mode: "delivery", at: "2026-12-03T13:00:00Z" }, null, now);
    expect(r).toContain("lead24h");
    expect(r).toContain("slot");
  });
  it("Entrega em mãos quinta seguinte 19h: dentro da regra", () => {
    expect(scheduleOverrides({ mode: "delivery", at: "2026-12-10T22:00:00Z" }, null, now)).toEqual([]);
  });
  it("Retirada no sábado é dia fora do padrão", () => {
    expect(scheduleOverrides({ mode: "pickup", at: "2026-12-12T18:00:00Z" }, null, now)).toContain("weekday");
  });
  it("data passada é retroativa", () => {
    expect(scheduleOverrides({ mode: "pickup", at: "2026-11-30T18:00:00Z" }, null, now)).toContain("past");
  });
  it("evento desativado", () => {
    const ev = { id: "e", name: "E", description: null, start_date: "2026-12-20", end_date: "2026-12-20", start_time: "14:00", end_time: "18:00", per_day_times: null, active: false } as any;
    expect(scheduleOverrides({ mode: "event", at: "2026-12-20T17:00:00Z" }, ev, now)).toContain("eventInactive");
  });
  it("estender pilha é exceção", () => {
    expect(scheduleOverrides({ mode: "stack", extendStack: true }, null, now)).toEqual(["stackDeadline"]);
  });
});

describe("validateExceptionReason", () => {
  it("exige motivo quando há exceção", () => {
    expect(validateExceptionReason(["lead24h"], "")).not.toBeNull();
    expect(validateExceptionReason(["lead24h"], "Combinado pelo WhatsApp")).toBeNull();
    expect(validateExceptionReason([], "")).toBeNull();
  });
});
