import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

/** Último motivo de exceção por pedido (somente admin, via RLS). */
export function useScheduleExceptions(enabled = true) {
  const [map, setMap] = useState<Record<string, string>>({});
  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    (supabase as any).from("schedule_exceptions").select("order_id, reason, created_at").order("created_at", { ascending: false }).limit(2000)
      .then(({ data }: any) => {
        if (!alive) return;
        const m: Record<string, string> = {};
        for (const r of data ?? []) if (!m[r.order_id]) m[r.order_id] = r.reason;
        setMap(m);
      });
    return () => { alive = false; };
  }, [enabled]);
  return map;
}
