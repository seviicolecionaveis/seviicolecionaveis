// Exceções de agendamento do admin (regras puras, seguras para o navegador).
import { validateSchedule, localParts, minLeadMs } from "./scheduling";
import { validateEventSchedule, isEventDayClosed, ymdOfIso, type PickupEvent } from "./events";

export const EXCEPTION_TOOLTIP = "Fora da regra padrão: será registrado como exceção";
export const EXCEPTION_WARNING = "Você está agendando fora do prazo/regra padrão";
export const EXCEPTION_REASONS = ["Combinado pelo WhatsApp", "Urgência do cliente", "Registro retroativo", "Evento extra", "Outro"] as const;

export const RULE_LABELS = {
  past: "Data/horário já passou (registro retroativo)",
  lead24h: "Antecedência mínima do período",
  weekday: "Dia da semana fora do padrão",
  slot: "Horário fora dos blocos padrão",
  eventInactive: "Evento desativado",
  eventWindow: "Fora do período ou horário do evento",
  stackDeadline: "Prazo de 30 dias da Pilha estendido",
} as const;
export type OverriddenRule = keyof typeof RULE_LABELS;

const DAY = 86_400_000;

/** Regras de data/horário que o agendamento sobrepõe (vazio = dentro da regra). */
export function scheduleOverrides(
  i: { mode: string; at?: string | null; extendStack?: boolean },
  ev: PickupEvent | null,
  now: Date = new Date(),
): OverriddenRule[] {
  const out: OverriddenRule[] = [];
  if (i.extendStack) out.push("stackDeadline");
  if (!i.at || !["pickup", "delivery", "event"].includes(i.mode)) return out;
  const ts = new Date(i.at).getTime();
  if (Number.isNaN(ts)) return out;
  if (ts < now.getTime()) out.push("past");
  else if (ts - now.getTime() < minLeadMs(now)) out.push("lead24h");
  // Avalia dia/horário isolado do prazo: "agora" bem antes do horário.
  const far = new Date(ts - 30 * DAY);
  if (i.mode === "pickup" || i.mode === "delivery") {
    const err = validateSchedule(i.mode, i.at, far);
    if (err?.includes("só")) out.push("weekday");
    else if (err) out.push("slot");
  } else if (ev) {
    if (!ev.active) out.push("eventInactive");
    if (validateEventSchedule({ ...ev, active: true }, ymdOfIso(i.at), localParts(i.at).time, far)) out.push("eventWindow");
    // Espelha fulfillment_apply: o dia do evento fecha na antecedência mínima do período.
    if (!out.includes("past") && !out.includes("lead24h") && isEventDayClosed({ ...ev, active: true }, ymdOfIso(i.at), now)) out.push("lead24h");
  }
  return out;
}

/** Motivo obrigatório quando há regra sobreposta. */
export function validateExceptionReason(rules: OverriddenRule[], reason?: string | null): string | null {
  if (!rules.length) return null;
  const r = (reason ?? "").trim();
  if (r.length < 3) return "Informe o motivo da exceção.";
  if (r.length > 300) return "Motivo muito longo (máx. 300 caracteres).";
  return null;
}

export function describeRules(rules: readonly string[]): string {
  return rules.map((r) => RULE_LABELS[r as OverriddenRule] ?? r).join("; ");
}
