import { describe, it, expect } from "vitest";
import {
  slotsFor,
  toIso,
  validateSchedule,
  isDayBookable,
  isDeliveryDayAllowed,
  isScheduleDayAllowed,
  nextBookableDay,
  HAND_DELIVERY_FEE_CENTS,
  DELIVERY_OVERRIDE_DATES,
} from "./scheduling";

const now = new Date("2026-10-01T12:00:00Z");

describe("agendamento", () => {
  it("taxa de entrega em mãos é R$15", () => {
    expect(HAND_DELIVERY_FEE_CENTS).toBe(1500);
  });
  it("retirada: blocos de 30 min das 14h às 19h", () => {
    const s = slotsFor("pickup");
    expect(s[0]).toBe("14:00");
    expect(s[s.length - 1]).toBe("18:30");
    expect(s).toHaveLength(10);
  });
  it("entrega só às quintas fora da janela de exceção", () => {
    expect(validateSchedule("delivery", toIso("2026-10-08", "19:00"), now)).toBeNull(); // quinta
    expect(validateSchedule("delivery", toIso("2026-10-07", "19:00"), now)).not.toBeNull(); // quarta
  });
  it("retirada só seg–sex", () => {
    expect(validateSchedule("pickup", toIso("2026-10-05", "14:30"), now)).toBeNull(); // segunda
    expect(validateSchedule("pickup", toIso("2026-10-10", "14:30"), now)).not.toBeNull(); // sábado
    expect(validateSchedule("pickup", toIso("2026-10-05", "19:00"), now)).not.toBeNull();
  });
});

describe("datas excepcionais de entrega em mãos", () => {
  it("a lista tem exatamente 21/12 e 28/12 de 2026", () => {
    expect([...DELIVERY_OVERRIDE_DATES].sort()).toEqual(["2026-12-21", "2026-12-28"]);
  });

  it("as segundas 21/12 e 28/12 são aceitas", () => {
    expect(isDeliveryDayAllowed("2026-12-21", 1)).toBe(true);
    expect(isDeliveryDayAllowed("2026-12-28", 1)).toBe(true);
  });

  it("dentro da janela, a quinta 24/12 fica bloqueada", () => {
    expect(isDeliveryDayAllowed("2026-12-24", 4)).toBe(false);
    expect(isDeliveryDayAllowed("2026-12-22", 2)).toBe(false);
  });

  it("o dia 17/12 não está agendável por falta de antecedência", () => {
    expect(isDayBookable("delivery", "2026-12-17", new Date("2026-12-17T20:57:00Z"))).toBe(false);
  });

  it("fora da janela, a quinta-feira volta a valer", () => {
    expect(isDeliveryDayAllowed("2027-01-07", 4)).toBe(true);
    expect(isDeliveryDayAllowed("2027-01-05", 2)).toBe(false); // terça
    expect(isDeliveryDayAllowed("2026-10-08", 4)).toBe(true); // antes da primeira exceção
  });

  it("31/12 fica bloqueado no calendário e na confirmação, mesmo sendo quinta", () => {
    const decemberNow = new Date("2026-12-17T21:12:00Z");
    expect(isDeliveryDayAllowed("2026-12-31", 4)).toBe(false);
    expect(isDayBookable("delivery", "2026-12-31", decemberNow)).toBe(false);
    expect(validateSchedule("delivery", toIso("2026-12-31", "19:00"), decemberNow)).toBe(
      "Entrega em mãos só acontece nas datas disponíveis no calendário.",
    );
    expect(nextBookableDay("delivery", new Date("2026-12-29T12:00:00Z"))).toBe("2027-01-07");
    expect(isScheduleDayAllowed("pickup", "2026-12-31", 4)).toBe(true);
  });

  it("a retirada não é afetada pela janela de entrega", () => {
    expect(isScheduleDayAllowed("pickup", "2026-12-24", 4)).toBe(true); // quinta útil
    expect(isScheduleDayAllowed("pickup", "2026-12-21", 1)).toBe(true); // segunda
    expect(isScheduleDayAllowed("pickup", "2026-12-20", 0)).toBe(false); // domingo
  });

  it("o calendário de entrega abre no dia 21/12 a partir de 17/12", () => {
    expect(nextBookableDay("delivery", new Date("2026-12-17T20:57:00Z"))).toBe("2026-12-21");
  });

  it("a entrega no dia 21/12 às 19h passa na validação completa", () => {
    expect(validateSchedule("delivery", toIso("2026-12-21", "19:00"), new Date("2026-12-17T20:57:00Z"))).toBeNull();
  });

  it("a entrega na quinta 24/12 é recusada com a mensagem de datas disponíveis", () => {
    expect(validateSchedule("delivery", toIso("2026-12-24", "19:00"), new Date("2026-12-17T20:57:00Z"))).toBe(
      "Entrega em mãos só acontece nas datas disponíveis no calendário.",
    );
  });
});
