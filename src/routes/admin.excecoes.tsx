import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { describeRules } from "@/lib/schedule-exceptions";

export const Route = createFileRoute("/admin/excecoes")({
  head: () => ({ meta: [{ title: "Exceções de agenda — Sevii Admin" }, { name: "robots", content: "noindex" }] }),
  component: ExceptionsPage,
});

const ymd = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: "America/Fortaleza" });
const fmt = (iso: string | null) => iso ? new Date(iso).toLocaleString("pt-BR", { timeZone: "America/Fortaleza", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "—";

function ExceptionsPage() {
  const { isAdmin, loading: authLoading } = useAuth();
  const [from, setFrom] = useState(ymd(new Date(Date.now() - 30 * 86_400_000)));
  const [to, setTo] = useState(ymd(new Date()));
  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!isAdmin) return;
    setLoading(true);
    (supabase as any).from("schedule_exceptions").select("*")
      .gte("created_at", `${from}T00:00:00-03:00`).lte("created_at", `${to}T23:59:59-03:00`)
      .order("created_at", { ascending: false }).limit(2000)
      .then(({ data }: any) => { setRows(data ?? []); setLoading(false); });
  }, [isAdmin, from, to]);

  const perWeek = useMemo(() => {
    const m = new Map<string, number>();
    for (const r of rows) {
      const d = new Date(r.created_at); const monday = new Date(d.getTime() - ((d.getUTCDay() + 6) % 7) * 86_400_000);
      const k = ymd(monday); m.set(k, (m.get(k) ?? 0) + 1);
    }
    return [...m.entries()].sort();
  }, [rows]);

  function exportCsv() {
    const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const head = ["Data", "Admin", "Pedido", "Regras", "Motivo", "Anterior", "Novo", "Agendado para", "Tela"];
    const lines = rows.map((r) => [fmt(r.created_at), r.admin_email, `#${r.order_id.slice(0, 8).toUpperCase()}`, describeRules(r.rules), r.reason, r.previous_value, r.new_value, fmt(r.scheduled_at), r.source].map(esc).join(";"));
    const blob = new Blob(["\ufeff" + [head.join(";"), ...lines].join("\n")], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `excecoes-${from}-a-${to}.csv`; a.click();
    URL.revokeObjectURL(a.href);
  }

  if (authLoading) return null;
  if (!isAdmin) return <div className="min-h-screen grid place-items-center text-sm">Acesso restrito. <Link to="/" className="ml-1 underline">Voltar</Link></div>;

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <Link to="/admin" className="text-xs text-muted-foreground hover:underline">← Admin</Link>
          <h1 className="text-xl font-bold">Exceções de agenda</h1>
          <p className="text-sm text-muted-foreground">Agendamentos feitos por admins fora da regra padrão. Registros não podem ser apagados.</p>
        </div>
        <button type="button" onClick={exportCsv} disabled={!rows.length} className="rounded-md bg-foreground px-3 py-2 text-xs font-semibold text-background disabled:opacity-40">Exportar CSV</button>
      </div>
      <div className="flex flex-wrap gap-2 text-sm">
        <label className="flex items-center gap-1">De <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="rounded-md border border-border bg-background px-2 py-1" /></label>
        <label className="flex items-center gap-1">Até <input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="rounded-md border border-border bg-background px-2 py-1" /></label>
      </div>
      {perWeek.length > 0 && <div className="flex flex-wrap gap-2 text-xs">{perWeek.map(([w, n]) => <span key={w} className="rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5">Semana de {w.split("-").reverse().join("/")}: <strong>{n}</strong></span>)}</div>}
      {loading ? <p className="text-sm text-muted-foreground">Carregando…</p> : rows.length === 0 ? <p className="rounded-lg border border-border bg-card p-6 text-center text-sm text-muted-foreground">Nenhuma exceção no período.</p> : (
        <div className="overflow-x-auto rounded-lg border border-border bg-card">
          <table className="w-full text-xs">
            <thead className="text-left text-muted-foreground"><tr>{["Data", "Admin", "Pedido", "Regra sobreposta", "Motivo", "Antes → Depois", "Tela"].map((h) => <th key={h} className="p-2">{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-border">
              {rows.map((r) => (
                <tr key={r.id} className="align-top">
                  <td className="p-2 whitespace-nowrap">{fmt(r.created_at)}</td>
                  <td className="p-2">{r.admin_email ?? "—"}</td>
                  <td className="p-2 font-mono"><Link to="/admin/orders/$orderId" params={{ orderId: r.order_id }} className="underline">#{r.order_id.slice(0, 8).toUpperCase()}</Link>{r.affected_count > 1 && <span className="block text-muted-foreground">em lote ({r.affected_count})</span>}</td>
                  <td className="p-2">{describeRules(r.rules)}</td>
                  <td className="p-2">{r.reason}</td>
                  <td className="p-2">{r.previous_value ?? "—"} → {r.new_value ?? "—"}</td>
                  <td className="p-2">{r.source}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
