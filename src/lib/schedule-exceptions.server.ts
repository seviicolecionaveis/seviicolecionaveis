import { supabaseAdmin } from "@/integrations/supabase/client.server";
import type { OverriddenRule } from "./schedule-exceptions";

export interface ExceptionRecord {
  orderIds: string[]; groupId?: string | null; operationKey?: string | null;
  admin: { id: string; email: string | null }; rules: OverriddenRule[]; reason: string;
  previous?: string | null; next?: string | null; mode?: string | null; scheduledAt?: string | null; source: string;
}

/** Grava a exceção (imutável) para cada pedido afetado. Chamado somente após checagem de admin. */
export async function recordScheduleExceptions(r: ExceptionRecord): Promise<void> {
  if (!r.rules.length || !r.orderIds.length) return;
  const rows = r.orderIds.map((id) => ({
    order_id: id, group_id: r.groupId ?? null, operation_key: r.operationKey ?? null,
    admin_id: r.admin.id, admin_email: r.admin.email, rules: r.rules, reason: r.reason.trim(),
    previous_value: r.previous ?? null, new_value: r.next ?? null, mode: r.mode ?? null,
    scheduled_at: r.scheduledAt ?? null, source: r.source, affected_count: r.orderIds.length,
  }));
  const { error } = await (supabaseAdmin as any).from("schedule_exceptions").insert(rows);
  if (error) throw new Error("Não foi possível registrar a exceção.");
}
