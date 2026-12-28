import { notifyOwner } from "@lovable.dev/email-js";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { z } from "zod";
import {
  quoteRequestSchema,
  quoteCode,
  quotePaymentAllowed,
  limitlessNumber,
  tcgdexImageUrl,
  type Quote,
} from "./japanese-quotes";
import {
  japaneseSet,
  japaneseSetsRaw,
  limitlessNames,
  limitlessSetNames,
  storedCardImage,
  tcgdex,
} from "./japanese-catalog.server";
type Caller = { supabase: SupabaseClient<Database>; userId: string };
async function checkAdmin(c: Caller) {
  const { data, error } = await c.supabase.rpc("has_role", { _user_id: c.userId, _role: "admin" });
  if (error || !data) throw new Error("Acesso exclusivo para administradores.");
}
async function hash(token: string) {
  return Array.from(
    new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token))),
  )
    .map((v) => v.toString(16).padStart(2, "0"))
    .join("");
}
function newToken() {
  return Array.from(crypto.getRandomValues(new Uint8Array(32)))
    .map((v) => v.toString(16).padStart(2, "0"))
    .join("");
}
export async function submitQuote(input: z.infer<typeof quoteRequestSchema>) {
  const sets = new Map<string, Awaited<ReturnType<typeof japaneseSet>>>();
  for (const id of new Set(input.items.map((i) => i.setId))) sets.set(id, await japaneseSet(id));
  const items = [];
  for (const i of input.items) {
    const set = sets.get(i.setId);
    const card = set?.cards.find((c) => c.id === i.cardId);
    if (!card || !set) throw new Error("Uma carta não pertence à coleção informada.");
    const detail = z
      .object({ category: z.string().optional() })
      .parse(await tcgdex(`cards/${encodeURIComponent(i.cardId)}`));
    const categories: Record<string, string> = {
      Pokemon: "Pokémon",
      Trainer: "Treinador",
      Energy: "Energia",
    };
    items.push({
      card_id: card.id,
      card_name: card.name,
      set_id: set.id,
      set_name: set.name,
      card_number: card.localId,
      image_url: await storedCardImage(set.serie.id, set.id, card.localId),
      finish: "Normal",
      category: categories[detail.category ?? ""] ?? null,
    });
  }
  const token = newToken();
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: id, error } = await supabaseAdmin.rpc("quote_create", {
    p_name: input.name,
    p_whatsapp: input.whatsapp,
    p_hash: await hash(token),
    p_items: items,
  });
  if (error || !id) throw new Error("Não foi possível salvar sua cotação. Tente novamente.");
  if (!input.trap)
    await notifyOwner(
      {
        subject: "Nova cotação de cartas japonesas",
        text: `Cotação #${quoteCode(id)}\nCliente: ${input.name}\nWhatsApp: ${input.whatsapp}\n${items.length} cartas.\nGerencie em https://seviicolecionaveis.com.br/admin/cotacoes/${id}`,
      },
      { apiKey: process.env["LOVABLE_API_KEY"], idempotencyKey: `japanese-quote-${id}` },
    );
  return { id, token };
}
async function loadQuote(id: string): Promise<Quote | null> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data, error } = await supabaseAdmin
    .from("quotes")
    .select(
      "id,created_at,customer_name,customer_whatsapp,status,sent_at,expires_at,selected_at,order_id,quote_items(id,card_id,card_name,set_id,set_name,card_number,image_url,finish,price_cents,unavailable,selected)",
    )
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error("Não foi possível carregar a cotação.");
  if (!data) return null;
  const { quote_items, ...q } = data;
  return { ...q, items: quote_items };
}
export async function readQuote(id: string, token: string) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data, error } = await supabaseAdmin
    .from("quote_access_links")
    .select("quote_id")
    .eq("quote_id", id)
    .eq("token_hash", await hash(token))
    .maybeSingle();
  if (error || !data) throw new Error("Link inválido ou incompleto. Use o link recebido da loja.");
  const quote = await loadQuote(id);
  if (!quote) throw new Error("Cotação não encontrada.");
  const { customer_whatsapp: _, ...safe } = quote;
  return safe;
}
export async function selectQuote(input: { id: string; token: string; ids: string[] }) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { error } = await supabaseAdmin.rpc("quote_select", {
    p_quote: input.id,
    p_hash: await hash(input.token),
    p_ids: input.ids,
  });
  if (error)
    throw new Error("Não foi possível salvar. Confira a validade e as cartas selecionadas.");
  return { ok: true };
}
export async function listQuotes(c: Caller, input: { status?: string; page: number }) {
  await checkAdmin(c);
  let query = c.supabase
    .from("quotes")
    .select("id,created_at,customer_name,customer_whatsapp,status,sent_at,expires_at,selected_at", {
      count: "exact",
    });
  if (input.status === "expired")
    query = query.eq("status", "quoted").lte("expires_at", new Date().toISOString());
  else if (input.status === "quoted")
    query = query.eq("status", "quoted").gt("expires_at", new Date().toISOString());
  else if (input.status === "pending" || input.status === "paid")
    query = query.eq("status", input.status);
  const { data, count, error } = await query
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .range((input.page - 1) * 30, input.page * 30 - 1);
  if (error) throw new Error("Não foi possível carregar as cotações.");
  return { quotes: data ?? [], total: count ?? 0 };
}
export async function adminQuote(c: Caller, id: string) {
  await checkAdmin(c);
  return loadQuote(id);
}
/** Guarda no dicionário os nomes em inglês das coleções que ainda não têm nenhum. */
export async function syncJapaneseNames(c: Caller) {
  await checkAdmin(c);
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const known = new Set<string>();
  for (let from = 0; ; ) {
    const { data, error } = await supabaseAdmin
      .from("japanese_card_names")
      .select("set_id")
      .order("set_id")
      .order("local_id")
      .range(from, from + 999);
    if (error) throw new Error("Não foi possível ler o dicionário de nomes.");
    if (!data.length) break;
    for (const r of data) known.add(r.set_id);
    from += data.length;
  }
  const all = await japaneseSetsRaw();
  // Nomes das coleções: guarda os que ainda faltam, a partir da lista do Limitless.
  const { data: named, error: namedError } = await supabaseAdmin
    .from("japanese_set_names")
    .select("set_id")
    .limit(1000);
  if (namedError) throw new Error("Não foi possível ler os nomes das coleções.");
  const hasName = new Set(named.map((r) => r.set_id));
  const unnamed = all.filter((s) => !hasName.has(s.id));
  let sets = 0;
  if (unnamed.length) {
    const english = await limitlessSetNames();
    const rows = unnamed.flatMap((s) => {
      const name_en = english.get(s.id.replace(/[^A-Za-z0-9]/g, "").toLowerCase());
      return name_en ? [{ set_id: s.id, name_ja: s.name, name_en }] : [];
    });
    if (rows.length) {
      const { error } = await supabaseAdmin
        .from("japanese_set_names")
        .upsert(rows, { onConflict: "set_id", ignoreDuplicates: true });
      if (error) throw new Error("Não foi possível guardar os nomes das coleções.");
      sets = rows.length;
    }
  }
  const pending = all.filter((s) => !known.has(s.id));
  // Coleções ainda sem cartas na TCGdex continuam pendentes; por isso todas são revistas a cada clique.
  const batch = pending.slice(0, 45);
  let added = 0;
  for (let i = 0; i < batch.length; i += 6)
    await Promise.all(
      batch.slice(i, i + 6).map(async (s) => {
        const set = z
          .object({
            cards: z.array(z.object({ localId: z.string(), name: z.string() })).default([]),
          })
          .parse(await tcgdex(`sets/${encodeURIComponent(s.id)}`));
        if (!set.cards.length) return;
        const names = await limitlessNames(s.id);
        const seen = new Set<string>();
        const rows = set.cards.flatMap((card) => {
          const name_en = names.get(limitlessNumber(card.localId));
          if (!name_en || seen.has(card.localId)) return [];
          seen.add(card.localId);
          return [{ set_id: s.id, local_id: card.localId, name_ja: card.name, name_en }];
        });
        if (!rows.length) return;
        const { error } = await supabaseAdmin
          .from("japanese_card_names")
          .upsert(rows, { onConflict: "set_id,local_id", ignoreDuplicates: true });
        if (error) throw new Error("Não foi possível guardar os nomes em inglês.");
        added += rows.length;
      }),
    );
  return { added, sets, remaining: Math.max(0, pending.length - batch.length) };
}
/** Corrige endereços de imagem já gravados: garante o sufixo e procura a arte das cartas sem imagem. */
export async function refreshQuoteImages(c: Caller) {
  await checkAdmin(c);
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const rows: { id: string; set_id: string; card_number: string; image_url: string | null }[] = [];
  for (let from = 0; ; ) {
    const { data, error } = await supabaseAdmin
      .from("quote_items")
      .select("id,set_id,card_number,image_url")
      .order("id")
      .range(from, from + 499);
    if (error) throw new Error("Não foi possível ler as cartas das cotações.");
    if (!data.length) break;
    rows.push(...data);
    from += data.length;
  }
  const changes: { id: string; image_url: string }[] = [];
  const missing = [];
  for (const r of rows) {
    const fixed = r.image_url
      ? (tcgdexImageUrl(r.image_url.replace(/\/low\.(webp|png)$/i, ""), "high") ?? r.image_url)
      : null;
    if (!fixed) missing.push(r);
    else if (fixed !== r.image_url) changes.push({ id: r.id, image_url: fixed });
  }
  // Cada carta sem imagem exige consultas externas: limita por clique.
  const batch = missing.slice(0, 40);
  const series = new Map<string, string | null>();
  for (const id of new Set(batch.map((r) => r.set_id)))
    series.set(
      id,
      await japaneseSet(id).then(
        (s) => s.serie.id,
        () => null,
      ),
    );
  let unresolved = missing.length - batch.length;
  for (let i = 0; i < batch.length; i += 8)
    await Promise.all(
      batch.slice(i, i + 8).map(async (r) => {
        const serie = series.get(r.set_id);
        const url = serie ? await storedCardImage(serie, r.set_id, r.card_number) : null;
        if (url) changes.push({ id: r.id, image_url: url });
        else unresolved++;
      }),
    );
  for (const ch of changes) {
    const { error } = await supabaseAdmin
      .from("quote_items")
      .update({ image_url: ch.image_url })
      .eq("id", ch.id);
    if (error) throw new Error("Não foi possível atualizar as imagens. Tente novamente.");
  }
  return { total: rows.length, updated: changes.length, withoutImage: unresolved };
}
export async function priceQuote(
  c: Caller,
  input: {
    id: string;
    send: boolean;
    items: { id: string; price_cents: number | null; unavailable: boolean }[];
  },
) {
  await checkAdmin(c);
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { error } = await supabaseAdmin.rpc("quote_price", {
    p_quote: input.id,
    p_actor: c.userId,
    p_items: input.items,
    p_send: input.send,
  });
  if (error)
    throw new Error(
      "Não foi possível salvar. Preencha todas as cartas; cotações já enviadas não podem ser alteradas.",
    );
  return { ok: true };
}
export async function quoteLink(c: Caller, id: string) {
  await checkAdmin(c);
  const q = await loadQuote(id);
  if (!q || q.status !== "quoted" || !q.expires_at || Date.parse(q.expires_at) <= Date.now())
    throw new Error("Marque uma cotação válida como enviada primeiro.");
  const token = newToken();
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { error } = await supabaseAdmin
    .from("quote_access_links")
    .insert({ quote_id: id, token_hash: await hash(token) });
  if (error) throw new Error("Não foi possível gerar o link.");
  return { token };
}

export async function checkoutQuote(
  c: Caller,
  input: { id: string; token: string; ids: string[]; termsVersion: string },
) {
  const { data: profile, error } = await c.supabase
    .from("profiles")
    .select("full_name,cpf")
    .eq("user_id", c.userId)
    .maybeSingle();
  const { data: auth, error: authError } = await c.supabase.auth.getUser();
  const { validCpf } = await import("./customer-payment");
  if (error || authError || !auth.user?.email || !validCpf(profile?.cpf))
    throw new Error("Entre na sua conta e preencha um CPF válido em Minha conta antes de pagar.");
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: id, error: saveError } = await supabaseAdmin.rpc("quote_checkout", {
    p_quote: input.id,
    p_hash: await hash(input.token),
    p_user: c.userId,
    p_ids: input.ids,
    p_email: auth.user.email,
    p_name: profile?.full_name || "Cliente",
    p_cpf: validCpf(profile?.cpf)!,
    p_terms: input.termsVersion,
  });
  if (saveError || !id)
    throw new Error(
      "Não foi possível fechar a cotação. Confira validade, seleção e termos; uma seleção já fechada não pode ser alterada.",
    );
  return { orderId: id };
}
export async function assertQuoteOrderPayment(orderId: string) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: order, error: orderError } = await supabaseAdmin
    .from("orders")
    .select("origin")
    .eq("id", orderId)
    .maybeSingle();
  if (orderError) throw new Error("Não foi possível verificar o pedido.");
  if (order?.origin !== "quote") return;
  const { data: q, error } = await supabaseAdmin
    .from("quotes")
    .select("status,expires_at,terms_version,terms_accepted_at")
    .eq("order_id", orderId)
    .maybeSingle();
  if (error || !q || !quotePaymentAllowed(q))
    throw new Error(
      "A cotação expirou ou não tem os termos aceitos. Solicite uma nova cotação à loja.",
    );
}
