// API HTTP do app Sevii (rotas em src/routes/api/public/app/*).
// O app usa o mesmo Supabase do site: o cliente manda o JWT do login dele
// em "Authorization: Bearer", validado como em requireSupabaseAuth. Os
// pedidos passam pelo mesmo código do checkout do site, com origin 'app'.
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { Database } from "@/integrations/supabase/types";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { formatSchedule, HAND_DELIVERY_PIX_KEY } from "@/lib/scheduling";
import { handDeliveryFeeCents } from "@/lib/hand-delivery";
import { parseVariants } from "@/lib/accessory-variants";
import type { PixInput } from "@/utils/payments.schemas";

export type AppAuth = { userId: string; supabase: ReturnType<typeof createClient<Database>> };

export class AppApiError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}

/** Valida o Bearer JWT do app (mesmo critério de requireSupabaseAuth). */
export async function authenticate(request: Request): Promise<AppAuth> {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) throw new AppApiError("Servidor sem configuração do Supabase.", 500);
  const header = request.headers.get("authorization") ?? "";
  if (!header.startsWith("Bearer ")) throw new AppApiError("Faça login para continuar.", 401);
  const token = header.slice("Bearer ".length).trim();
  if (!token) throw new AppApiError("Faça login para continuar.", 401);
  const supabase = createClient<Database>(url, key, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { storage: undefined, persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await supabase.auth.getClaims(token);
  const sub = data?.claims?.sub;
  if (error || !sub) throw new AppApiError("Sessão expirada. Entre de novo.", 401);
  return { userId: sub, supabase };
}

/** Exige que o usuário seja admin ou dono do app (app_profiles.role), checado com o JWT dele. */
export async function requireAppAdmin(auth: AppAuth): Promise<void> {
  // app_is_admin é uma função do app, ainda fora dos tipos gerados do site.
  const rpc = auth.supabase.rpc as unknown as (
    fn: string,
  ) => Promise<{ data: unknown; error: unknown }>;
  const { data, error } = await rpc.call(auth.supabase, "app_is_admin");
  if (error || data !== true) throw new AppApiError("Acesso negado.", 403);
}
/** Lê o corpo JSON e valida com o schema. */
export async function readBody<T>(request: Request, schema: z.ZodType<T>): Promise<T> {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    throw new AppApiError("JSON inválido.");
  }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    throw new AppApiError(
      `Dados inválidos${issue ? ` (${issue.path.join(".") || "corpo"}: ${issue.message})` : ""}.`,
    );
  }
  return parsed.data;
}

/** Executa o handler e converte erros em JSON { error } com o status certo. */
export async function appRoute(fn: () => Promise<unknown>): Promise<Response> {
  try {
    const result = await fn();
    return Response.json(result ?? { ok: true }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    if (e instanceof AppApiError) return Response.json({ error: e.message }, { status: e.status });
    if (e instanceof Response) {
      const text = await e.text().catch(() => "");
      return Response.json({ error: text || "Erro." }, { status: e.status || 400 });
    }
    const message = e instanceof Error ? e.message : String(e);
    console.error("[app-api]", message);
    return Response.json({ error: message || "Erro inesperado." }, { status: 400 });
  }
}

// ---------------------------------------------------------------------------
// Itens do carrinho do app → itens do checkout do site
// ---------------------------------------------------------------------------

/**
 * O app identifica os produtos do site como na view app_catalog:
 * 'site-<uuid>' (carta), 'site-l-<id>' (lacrado), 'site-a-<id>[.<variante>]'
 * (acessório) e 'site-v-<id>' (videogame). Aqui viram os mesmos itens que o
 * carrinho do site manda. O preço é recalculado no servidor pelo checkout.
 */
export const AppItemSchema = z.object({
  productId: z.string().min(6).max(120),
  quantity: z.number().int().positive().max(100),
});
export type AppItem = z.infer<typeof AppItemSchema>;
type SiteItem = PixInput["items"][number];

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const UNAVAILABLE = "Um item do carrinho não está mais disponível. Atualize o carrinho.";
const price = (cents: unknown) => Math.max(1, Number(cents ?? 0)) / 100;

export async function resolveAppItems(items: AppItem[]): Promise<SiteItem[]> {
  const out: SiteItem[] = [];
  for (const { productId, quantity } of items) {
    if (productId.startsWith("site-l-")) {
      const id = productId.slice(7);
      const { data: s } = await supabaseAdmin
        .from("sealed_products")
        .select("id, title, images, price_cents, is_preorder, release_date")
        .eq("id", id)
        .maybeSingle();
      if (!s) throw new AppApiError(UNAVAILABLE);
      const release = s.release_date
        ? new Date(`${s.release_date}T00:00:00`).toLocaleDateString("pt-BR")
        : null;
      const prefix = s.is_preorder ? `[Pré-venda${release ? ` ${release}` : ""}] ` : "";
      out.push({
        cardId: `sealed:${s.id}`,
        name: `${prefix}${s.title}`,
        image: s.images?.[0] ?? null,
        collection: "Selado",
        number: "—",
        finish: "Selado",
        language: "—",
        condition: "NM",
        unitPrice: price(s.price_cents),
        quantity,
      });
      continue;
    }
    if (productId.startsWith("site-a-")) {
      const rest = productId.slice(7);
      const id = rest.slice(0, 36);
      const variantId = rest.length > 37 ? rest.slice(37) : null;
      const { data: a } = await supabaseAdmin
        .from("accessories")
        .select("id, title, images, price_cents, category, variants")
        .eq("id", id)
        .maybeSingle();
      if (!a) throw new AppApiError(UNAVAILABLE);
      const variant = variantId ? parseVariants(a.variants).find((v) => v.id === variantId) : null;
      if (variantId && !variant) throw new AppApiError(UNAVAILABLE);
      out.push({
        cardId: variant ? `accessory:${a.id}:${variant.id}` : `accessory:${a.id}`,
        name: variant ? `${a.title} — ${variant.name}` : a.title,
        image: a.images?.[0] ?? null,
        collection: "Acessório",
        number: "—",
        finish: (a.category ?? "Acessório").slice(0, 50),
        language: "—",
        condition: "NM",
        unitPrice: price(variant?.price_cents ?? a.price_cents),
        quantity,
      });
      continue;
    }
    if (productId.startsWith("site-v-")) {
      const id = productId.slice(7);
      const { data: g } = await supabaseAdmin
        .from("videogames")
        .select("id, title, images, price_cents, platform, region, condition")
        .eq("id", id)
        .maybeSingle();
      if (!g) throw new AppApiError(UNAVAILABLE);
      out.push({
        cardId: `videogame:${g.id}`,
        name: g.title,
        image: g.images?.[0] ?? null,
        collection: "Videogame",
        number: "—",
        finish: String(g.platform ?? "Videogame").slice(0, 50),
        language: String(g.region ?? "—").slice(0, 50),
        condition: g.condition ? String(g.condition).slice(0, 10) : null,
        unitPrice: price(g.price_cents),
        quantity,
      });
      continue;
    }
    if (productId.startsWith("site-") && UUID.test(productId.slice(5))) {
      const { data: c } = await supabaseAdmin
        .from("cards")
        .select(
          "id, name, image, collection, card_number, finish, language, condition, base_price_cents",
        )
        .eq("id", productId.slice(5))
        .maybeSingle();
      if (!c) throw new AppApiError(UNAVAILABLE);
      out.push({
        cardId: c.id,
        name: c.name,
        image: c.image ?? null,
        collection: c.collection ?? null,
        number: c.card_number ?? null,
        finish: String(c.finish),
        language: String(c.language),
        condition: c.condition ? String(c.condition) : null,
        unitPrice: price(c.base_price_cents),
        quantity,
      });
      continue;
    }
    throw new AppApiError("Este produto só existe no app antigo e não pode ser comprado por aqui.");
  }
  return out;
}

// ---------------------------------------------------------------------------
// Checkout do app → entrada do checkout do site (PixInput sem os itens)
// ---------------------------------------------------------------------------

const ShippingQuoteSchema = z.object({
  serviceId: z.string().min(1).max(100),
  serviceName: z.string().min(1).max(100),
  company: z.string().min(1).max(100),
  priceCents: z.number().int().min(0).max(1_000_000),
});

export const AppShippingSchema = z.object({
  /** correios = Correios/transportadora; pickup = Retirada em mãos; delivery = Entrega em mãos; event = Retirada em eventos; card_stack = Pilha de Cartas */
  method: z.enum(["correios", "pickup", "delivery", "event", "card_stack"]),
  quote: ShippingQuoteSchema.optional().nullable(),
  at: z.string().datetime().optional().nullable(),
  eventId: z.string().uuid().optional().nullable(),
  pickupPoint: z.enum(["aeroporto"]).optional().nullable(),
  deliveryInfo: z.string().max(500).optional().nullable(),
  /** pedidos anteriores para juntar na mesma retirada/entrega/evento */
  orderIds: z.array(z.string().uuid()).max(500).optional(),
});

const AddressSchema = z.object({
  recipientName: z.string().min(2).max(150),
  cpf: z.string().max(20).optional().nullable(),
  phone: z.string().min(8).max(30),
  cep: z.string().min(8).max(10),
  street: z.string().min(2).max(200),
  number: z.string().min(1).max(20),
  complement: z.string().max(100).optional().nullable(),
  neighborhood: z.string().min(1).max(150),
  city: z.string().min(1).max(100),
  state: z.string().min(2).max(2),
});

export const AppCheckoutSchema = z.object({
  items: z.array(AppItemSchema).min(1).max(500),
  shipping: AppShippingSchema,
  address: AddressSchema,
  notes: z.string().max(1500).optional().nullable(),
  favoritePokemon: z.string().max(60).optional().nullable(),
  couponCode: z.string().max(50).optional().nullable(),
  storeCreditCents: z.number().int().min(0).max(100_000_000).optional(),
  pointsToRedeem: z.number().int().min(0).max(10_000_000).optional().nullable(),
});
export type AppCheckout = z.infer<typeof AppCheckoutSchema>;

const PICKUP_LABELS = {
  aeroporto: "Aeroporto — Av. Silvério Leite Fontes, 1128, Palm Ville Residence",
} as const;

/** Monta as observações do pedido no mesmo formato do checkout do site. */
async function buildNotes(input: AppCheckout): Promise<string | null> {
  const s = input.shipping;
  let line = "";
  if (s.method === "event") {
    let name = "Evento";
    if (s.eventId) {
      const { data: ev } = await supabaseAdmin
        .from("events")
        .select("name")
        .eq("id", s.eventId)
        .maybeSingle();
      if (ev?.name) name = ev.name;
    }
    line = `Retirada em eventos: ${name} — ${s.at ? formatSchedule("pickup", s.at) : "horário a definir"}.`;
  } else if (s.method === "delivery") {
    const fee = handDeliveryFeeCents(input.address) ?? 0;
    line = `Entrega em mãos (${input.address.city}) — ${s.at ? formatSchedule("delivery", s.at) : "data a definir"}. Taxa R$ ${(fee / 100).toFixed(2).replace(".", ",")} via Pix (${HAND_DELIVERY_PIX_KEY}) — aguardando comprovante.${s.deliveryInfo?.trim() ? `\nInformações adicionais: ${s.deliveryInfo.trim()}` : ""}`;
  } else if (s.method === "pickup") {
    line = `Retirada em mãos: ${PICKUP_LABELS[s.pickupPoint ?? "aeroporto"]} — ${s.at ? formatSchedule("pickup", s.at) : "horário a definir"}.`;
  }
  const fav = input.favoritePokemon?.trim()
    ? `Pokémons favoritos: ${input.favoritePokemon.trim()}`
    : "";
  const combined = [line, fav, input.notes?.trim() ?? ""].filter(Boolean).join("\n\n");
  return combined ? combined.slice(0, 2000) : null;
}

/** Converte o checkout do app na entrada do checkout do site. */
export async function toSiteCheckout(input: AppCheckout): Promise<PixInput> {
  const s = input.shipping;
  const items = await resolveAppItems(input.items);
  const base = {
    items,
    address: input.address,
    notes: await buildNotes(input),
    couponCode: input.couponCode?.trim() || null,
    storeCreditCents: input.storeCreditCents ?? 0,
    pointsToRedeem: input.pointsToRedeem ?? 0,
  };
  if (s.method === "correios") {
    if (!s.quote) throw new AppApiError("Escolha uma opção de frete.");
    return { ...base, shippingMethod: "fixed", shippingQuote: s.quote, schedule: null };
  }
  if (s.method === "card_stack") {
    return { ...base, shippingMethod: "card_stack", shippingQuote: null, schedule: null };
  }
  if (!s.at) throw new AppApiError("Escolha o dia e horário.");
  if (s.method === "event") {
    if (!s.eventId) throw new AppApiError("Escolha o evento em que você vai retirar o pedido.");
    return {
      ...base,
      shippingMethod: "arrange",
      shippingQuote: null,
      schedule: { kind: "event", at: s.at, eventId: s.eventId, orderIds: s.orderIds ?? [] },
    };
  }
  return {
    ...base,
    shippingMethod: "arrange",
    shippingQuote: null,
    schedule: { kind: s.method, at: s.at, orderIds: s.orderIds ?? [] },
  };
}

// ---------------------------------------------------------------------------
// Disponibilidade de agenda (mesmas regras do site: scheduling.ts e events.ts)
// ---------------------------------------------------------------------------

export async function scheduleAvailability(days = 21) {
  const { slotsFor, isSlotBookable, todayYmd, addDaysYmd, toIso } =
    await import("@/lib/scheduling");
  const { eventDays, eventSlotsForDay, isEventDayClosed } = await import("@/lib/events");
  const today = todayYmd();
  const list = (kind: "delivery" | "pickup") => {
    const out: { date: string; slots: string[] }[] = [];
    for (let i = 0; i <= days; i++) {
      const date = addDaysYmd(today, i);
      const slots = slotsFor(kind)
        .map((t) => toIso(date, t))
        .filter((iso) => isSlotBookable(kind, iso));
      if (slots.length) out.push({ date, slots });
    }
    return out;
  };
  const { data: rows } = await supabaseAdmin
    .from("events")
    .select("*")
    .eq("active", true)
    .gte("end_date", new Date(Date.now() - 3 * 86_400_000).toISOString().slice(0, 10))
    .order("start_date", { ascending: true });
  const events = (rows ?? []).map((r) => {
    const ev = {
      id: r.id,
      name: r.name,
      description: r.description ?? null,
      start_date: r.start_date,
      end_date: r.end_date,
      start_time: String(r.start_time).slice(0, 5),
      end_time: String(r.end_time).slice(0, 5),
      per_day_times:
        (r.per_day_times as Record<string, { start: string; end: string }> | null) ?? null,
      active: r.active,
    };
    return {
      id: ev.id,
      name: ev.name,
      description: ev.description,
      startDate: ev.start_date,
      endDate: ev.end_date,
      days: eventDays(ev)
        .filter((d) => !isEventDayClosed(ev, d))
        .map((date) => ({ date, slots: eventSlotsForDay(ev, date).map((t) => toIso(date, t)) }))
        .filter((d) => d.slots.length),
    };
  });
  return {
    delivery: list("delivery"),
    pickup: list("pickup"),
    events: events.filter((e) => e.days.length),
  };
}
