import { useEffect, useState } from "react";
import { AlertTriangle } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { describeRules, EXCEPTION_REASONS, EXCEPTION_WARNING, RULE_LABELS, type OverriddenRule } from "@/lib/schedule-exceptions";

/** Aviso âmbar + motivo obrigatório quando o admin agenda fora da regra padrão. */
export function ScheduleExceptionNotice({ rules, reason, onReason, count }: {
  rules: OverriddenRule[]; reason: string; onReason: (v: string) => void; count?: number;
}) {
  if (!rules.length) return null;
  return (
    <div className="space-y-2 rounded-md border border-amber-400 bg-amber-50 p-3 text-amber-950" data-testid="schedule-exception">
      <p className="flex items-center gap-1.5 text-sm font-semibold"><AlertTriangle className="h-4 w-4 shrink-0" />{EXCEPTION_WARNING}</p>
      <ul className="list-disc pl-5 text-xs">{rules.map((r) => <li key={r}>{RULE_LABELS[r]}</li>)}</ul>
      {count && count > 1 ? <p className="text-xs">O motivo vale para os {count} pedidos incluídos.</p> : null}
      <div className="flex flex-wrap gap-1.5">
        {EXCEPTION_REASONS.map((r) => (
          <button key={r} type="button" onClick={() => onReason(r === "Outro" ? "" : r)}
            className={`rounded-full border px-2 py-0.5 text-xs ${reason === r ? "border-amber-600 bg-amber-200" : "border-amber-300 bg-white"}`}>{r}</button>
        ))}
      </div>
      <label className="block text-xs font-medium">Motivo da exceção (obrigatório)
        <input aria-label="Motivo da exceção" maxLength={300} value={reason} onChange={(e) => onReason(e.target.value)}
          className="mt-1 w-full rounded-md border border-amber-300 bg-white px-2 py-1.5 text-sm" placeholder="Ex.: Combinado pelo WhatsApp" />
      </label>
    </div>
  );
}

/** Badge "Exceção" com o motivo no tooltip. */
export function ExceptionBadge({ reason }: { reason?: string | null }) {
  return <span title={reason ? `Exceção: ${reason}` : "Agendamento excepcional"} className="inline-flex items-center gap-1 rounded-full border border-amber-400 bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold uppercase text-amber-900"><AlertTriangle className="h-3 w-3" />Exceção</span>;
}

/** Histórico imutável de exceções de um pedido. */
export function OrderExceptionHistory({ orderId, refreshKey }: { orderId: string; refreshKey?: unknown }) {
  const [rows, setRows] = useState<any[]>([]);
  useEffect(() => {
    (supabase as any).from("schedule_exceptions").select("*").eq("order_id", orderId).order("created_at", { ascending: false })
      .then(({ data }: any) => setRows(data ?? []));
  }, [orderId, refreshKey]);
  if (!rows.length) return null;
  return (
    <div className="space-y-1 rounded-md border border-amber-300 bg-amber-50 p-2 text-xs text-amber-950">
      <p className="flex items-center gap-2 font-semibold"><ExceptionBadge reason={rows[0].reason} /> Agendamentos excepcionais</p>
      <ul className="list-disc pl-4 space-y-0.5">
        {rows.map((r) => (
          <li key={r.id}>{new Date(r.created_at).toLocaleString("pt-BR", { timeZone: "America/Fortaleza" })} — {r.admin_email ?? "admin"} ({r.source}): {describeRules(r.rules)}. Motivo: {r.reason}. {r.previous_value ?? "—"} → {r.new_value ?? "—"}</li>
        ))}
      </ul>
    </div>
  );
}
