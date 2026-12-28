import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

export interface AdminNotification {
  id: string;
  kind: string;
  action: string | null;
  source: string | null;
  title: string;
  target_type: "order" | "service_order" | "quote";
  target_id: string;
  target_code: string | null;
  customer_name: string | null;
  modality: string | null;
  scheduled_at: string | null;
  event_id: string | null;
  event_name: string | null;
  details: any;
  read_at: string | null;
  created_at: string;
}

// Uma única consulta e um único canal para todas as telas do admin abertas ao
// mesmo tempo (sininho + tela), em vez de uma por componente.
const MAX_ROWS = 300;
const POLL_MS = 15_000;
let rows: AdminNotification[] = [];
let inFlight: Promise<void> | null = null;
let timer: ReturnType<typeof setInterval> | null = null;
let channel: ReturnType<typeof supabase.channel> | null = null;
const listeners = new Set<() => void>();

function setRows(next: AdminNotification[]) {
  rows = next;
  listeners.forEach((l) => l());
}

function loadShared(): Promise<void> {
  if (!inFlight) {
    inFlight = (async () => {
      const { data, error } = await (supabase as any)
        .from("admin_notifications").select("*").order("created_at", { ascending: false }).limit(MAX_ROWS);
      if (!error) setRows((data ?? []) as AdminNotification[]);
    })().finally(() => { inFlight = null; });
  }
  return inFlight;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (listeners.size === 1) {
    void loadShared();
    timer = setInterval(() => {
      if (document.visibilityState === "visible") void loadShared();
    }, POLL_MS);
    channel = supabase.channel(`admin-notifications-${Math.random().toString(36).slice(2)}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "admin_notifications" }, () => { void loadShared(); })
      .subscribe();
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) {
      if (timer) clearInterval(timer);
      timer = null;
      if (channel) void supabase.removeChannel(channel);
      channel = null;
    }
  };
}

/** Notificações do admin, atualizadas a cada 15s e em tempo real. */
export function useAdminNotifications(limit = 200) {
  const [all, setAll] = useState<AdminNotification[]>(rows);
  useEffect(() => {
    const update = () => setAll(rows);
    update();
    return subscribe(update);
  }, []);
  const items = useMemo(() => all.slice(0, limit), [all, limit]);
  const load = useCallback(() => loadShared(), []);
  const markRead = async (id: string) => {
    const now = new Date().toISOString();
    setRows(rows.map((n) => (n.id === id ? { ...n, read_at: now } : n)));
    await (supabase as any).from("admin_notifications").update({ read_at: now }).eq("id", id);
  };
  const markAllRead = async () => {
    const now = new Date().toISOString();
    setRows(rows.map((n) => (n.read_at ? n : { ...n, read_at: now })));
    await (supabase as any).from("admin_notifications").update({ read_at: now }).is("read_at", null);
  };
  const unread = items.filter((n) => !n.read_at);
  const unreadTargets = new Set(unread.map((n) => n.target_id));
  return { items, unread, unreadTargets, markRead, markAllRead, reload: load };
}
