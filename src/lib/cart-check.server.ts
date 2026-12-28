import { createClient } from "@supabase/supabase-js";
import { getRequest } from "@tanstack/react-start/server";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { parseAccessoryCartId, parseVariants } from "@/lib/accessory-variants";
import {
  describeDifferences,
  nameLikePattern,
  normalizeName,
  priceDifference,
  rankAlternatives,
  type CartAlternative,
} from "@/lib/cart-alternatives";
import { pickCardVariant, variantCartId } from "@/lib/card-variant";
import type { CartCheckLine } from "@/lib/cart-stock";
import { TEST_ADMIN_CARD_ID } from "@/lib/test-card";

export interface CartLineInput {
  id: string;
  cardId: string;
  name: string;
  collection?: string | null | undefined;
  number?: string | null | undefined;
  finish: string;
  language: string;
  condition?: string | null | undefined;
  /** Subtipo da carta de Liga; ausente em carrinhos antigos. */
  ligaSubcategory?: string | null | undefined;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const nfc = (v: string | null | undefined) => (v ?? "").normalize("NFC").trim();
const isMagnet = (finish: string) =>
  nfc(finish).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, "") === "ima";
const PRODUCT_TABLES = { "panel:": "panels", "sealed:": "sealed_products", "videogame:": "videogames" } as const;
type ProductPrefix = keyof typeof PRODUCT_TABLES;
const productPrefix = (cardId: string): ProductPrefix | null =>
  (Object.keys(PRODUCT_TABLES) as ProductPrefix[]).find((p) => cardId.startsWith(p)) ?? null;

/** Usuário do pedido, quando a chamada vem de alguém logado; visitantes seguem sem conta. */
export async function optionalUserId(): Promise<string | null> {
  try {
    const header = getRequest()?.headers.get("authorization") ?? "";
    if (!header.startsWith("Bearer ")) return null;
    const url = process.env["SUPABASE_URL"];
    const key = process.env["SUPABASE_PUBLISHABLE_KEY"];
    if (!url || !key) return null;
    const client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data } = await client.auth.getClaims(header.slice("Bearer ".length));
    return typeof data?.claims?.sub === "string" ? data.claims.sub : null;
  } catch {
    return null;
  }
}

type CardRow = {
  id: string; name: string; collection: string; card_number: string; finish: string; language: string;
  condition: string; stock: number; event_reserved: number; base_price_cents: number | null; image: string;
  liga_subcategory: string | null;
};
const CARD_COLUMNS = "id, name, collection, card_number, finish, language, condition, stock, event_reserved, base_price_cents, image, liga_subcategory";

function chunk<T>(list: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
}

async function cardsByNames(names: string[]): Promise<CardRow[]> {
  const rows: CardRow[] = [];
  for (const part of chunk(names, 40)) {
    for (let from = 0; ; ) {
      const { data, error } = await supabaseAdmin
        .from("cards").select(CARD_COLUMNS).in("name", part).order("id").range(from, from + 999);
      if (error) throw new Error(error.message);
      if (!data || data.length === 0) break;
      rows.push(...(data as CardRow[]));
      from += data.length;
    }
  }
  return rows;
}

/** Preço cobrado no pagamento: o da carta, ou o da tabela de preços quando a carta não tem um próprio. */
async function cardPrices(rows: CardRow[]): Promise<Map<string, number>> {
  const prices = new Map<string, number>();
  const missing: CardRow[] = [];
  for (const r of rows) {
    if (r.base_price_cents != null) prices.set(r.id, Number(r.base_price_cents));
    else missing.push(r);
  }
  if (missing.length === 0) return prices;
  const names = [...new Set(missing.map((r) => r.name))];
  for (const part of chunk(names, 40)) {
    const allPrices = [];
    for (let offset = 0; ; ) {
      const { data, error } = await supabaseAdmin.from("card_prices")
        .select("card_name, collection, card_number, finish, language, price_cents")
        .in("card_name", part).order("id").range(offset, offset + 999);
      if (error) throw new Error(error.message);
      if (!data?.length) break;
      allPrices.push(...data);
      offset += data.length;
    }
    for (const r of missing) {
      const hit = allPrices.find(
        (p) => p.card_name === r.name && p.collection === r.collection && p.card_number === r.card_number &&
          p.finish === r.finish && p.language === r.language && p.price_cents != null,
      );
      if (hit?.price_cents != null && !prices.has(r.id)) prices.set(r.id, Number(hit.price_cents));
    }
  }
  return prices;
}

/** Unidades presas em pedidos de outras pessoas que ainda aguardam pagamento. */
async function cardReservations(cardIds: string[], userId: string | null): Promise<Map<string, number>> {
  const map = new Map<string, number>();
  const nowIso = new Date().toISOString();
  for (const part of chunk(cardIds, 150)) {
    for (let offset = 0; ; ) {
      const { data, error } = await supabaseAdmin.from("stock_reservations")
        .select("card_id, quantity, user_id").in("card_id", part).gt("expires_at", nowIso)
        .order("id").range(offset, offset + 999);
      if (error) throw new Error(error.message);
      if (!data?.length) break;
      for (const r of data) {
        if (userId && r.user_id === userId) continue; // pending orders of this customer are cancelled before the next payment
        map.set(r.card_id, (map.get(r.card_id) ?? 0) + (r.quantity ?? 0));
      }
      offset += data.length;
    }
  }
  return map;
}

function matchCard(rows: CardRow[], line: CartLineInput): CardRow | undefined {
  const name = nfc(line.name);
  const finish = nfc(line.finish);
  const language = nfc(line.language);
  const collection = nfc(line.collection);
  const number = nfc(line.number);
  const condition = nfc(line.condition);
  return pickCardVariant(rows.filter(
    (r) => r.name === name && r.finish === finish && r.language === language &&
      (!collection || r.collection === collection) && (!number || r.card_number === number) &&
      (!condition || r.condition === condition),
  ), line.ligaSubcategory);
}

/**
 * Confere cada linha do carrinho com o estoque e o preço atuais, usando as mesmas
 * regras da criação do pagamento (carta localizada por nome/coleção/número/acabamento/
 * idioma/condição, unidades em eventos e reservas de outros pedidos descontadas).
 */
export async function checkCartLinesServer(lines: CartLineInput[], userId: string | null): Promise<CartCheckLine[]> {
  const out = new Map<string, CartCheckLine>();
  const gone = (id: string): CartCheckLine => ({ id, available: 0, priceCents: null, stockKey: null });

  // Cartas avulsas
  const cardLines = lines.filter((l) => !productPrefix(l.cardId) && !l.cardId.startsWith("accessory:"));
  const realCardLines = cardLines.filter((l) => !isMagnet(l.finish));
  for (const l of cardLines) if (isMagnet(l.finish)) out.set(l.id, { id: l.id, available: null, priceCents: null, stockKey: null });
  if (realCardLines.length > 0) {
    const rows = await cardsByNames([...new Set(realCardLines.map((l) => nfc(l.name)))]);
    const matched = new Map<string, CardRow>();
    for (const l of realCardLines) {
      const row = matchCard(rows, l);
      if (row) matched.set(l.id, row);
    }
    const used = [...new Map([...matched.values()].map((r) => [r.id, r])).values()];
    const [prices, reserved] = await Promise.all([
      cardPrices(used),
      cardReservations(used.map((r) => r.id), userId),
    ]);
    for (const l of realCardLines) {
      const row = matched.get(l.id);
      const price = row ? prices.get(row.id) : undefined;
      if (!row || price == null || price <= 0) { out.set(l.id, gone(l.id)); continue; }
      const available = Math.max(0, Number(row.stock ?? 0) - Number(row.event_reserved ?? 0) - (reserved.get(row.id) ?? 0));
      out.set(l.id, { id: l.id, available, priceCents: price, stockKey: row.id });
    }
  }

  // Painéis, lacrados e videogames
  for (const prefix of Object.keys(PRODUCT_TABLES) as ProductPrefix[]) {
    const group = lines.filter((l) => l.cardId.startsWith(prefix));
    if (group.length === 0) continue;
    const ids = [...new Set(group.map((l) => l.cardId.slice(prefix.length)).filter((id) => UUID_RE.test(id)))];
    const { data, error } = ids.length
      ? await supabaseAdmin.from(PRODUCT_TABLES[prefix]).select("id, price_cents, active, stock").in("id", ids)
      : { data: [], error: null };
    if (error) throw new Error(error.message);
    // Unidades presas em pedidos de outras pessoas que ainda aguardam pagamento.
    const held = new Map<string, number>();
    if (ids.length) {
      const res = await supabaseAdmin.from("product_stock_reservations")
        .select("product_id, quantity, user_id").eq("product_kind", prefix.slice(0, -1)).in("product_id", ids)
        .gt("expires_at", new Date().toISOString());
      if (res.error) throw new Error(res.error.message);
      for (const r of res.data ?? []) {
        if (userId && r.user_id === userId) continue; // pending orders of this customer are cancelled before the next payment
        held.set(r.product_id, (held.get(r.product_id) ?? 0) + (r.quantity ?? 0));
      }
    }
    for (const l of group) {
      const row = (data ?? []).find((r) => r.id === l.cardId.slice(prefix.length));
      const price = Number(row?.price_cents ?? 0);
      if (!row || row.active === false || price <= 0) { out.set(l.id, gone(l.id)); continue; }
      out.set(l.id, { id: l.id, available: Math.max(0, Number(row.stock ?? 0) - (held.get(row.id) ?? 0)), priceCents: price, stockKey: l.cardId });
    }
  }

  // Acessórios (com variações e reservas próprias)
  const accLines = lines.filter((l) => l.cardId.startsWith("accessory:"));
  if (accLines.length > 0) {
    const ids = [...new Set(accLines.map((l) => parseAccessoryCartId(l.cardId).accessoryId).filter((id) => UUID_RE.test(id)))];
    const nowIso = new Date().toISOString();
    const [accs, reservations, own] = await Promise.all([
      ids.length ? supabaseAdmin.from("accessories").select("id, price_cents, active, stock, variants").in("id", ids) : { data: [], error: null },
      ids.length ? supabaseAdmin.from("accessory_stock_reservations").select("accessory_id, variant_id, quantity, order_id").in("accessory_id", ids).gt("expires_at", nowIso) : { data: [], error: null },
      userId ? supabaseAdmin.from("orders").select("id").eq("user_id", userId).eq("status", "pending") : { data: [], error: null },
    ]);
    if (accs.error) throw new Error(accs.error.message);
    if (reservations.error) throw new Error(reservations.error.message);
    const ownOrders = new Set((own.data ?? []).map((o) => o.id));
    for (const l of accLines) {
      const { accessoryId, variantId } = parseAccessoryCartId(l.cardId);
      const acc = (accs.data ?? []).find((a) => a.id === accessoryId);
      if (!acc || acc.active === false) { out.set(l.id, gone(l.id)); continue; }
      const variants = parseVariants(acc.variants);
      const variant = variantId ? variants.find((v) => v.id === variantId) : null;
      if ((variantId && !variant) || (!variantId && variants.length > 0)) { out.set(l.id, gone(l.id)); continue; }
      const price = Number(variant ? variant.price_cents ?? acc.price_cents ?? 0 : acc.price_cents ?? 0);
      if (price <= 0) { out.set(l.id, gone(l.id)); continue; }
      const held = (reservations.data ?? [])
        .filter((r) => r.accessory_id === accessoryId && (r.variant_id ?? "") === (variantId ?? "") && !ownOrders.has(r.order_id))
        .reduce((s, r) => s + (r.quantity ?? 0), 0);
      const stock = variant ? variant.stock : Number(acc.stock ?? 0);
      out.set(l.id, { id: l.id, available: Math.max(0, stock - held), priceCents: price, stockKey: l.cardId });
    }
  }

  return lines.map((l) => out.get(l.id) ?? { id: l.id, available: null, priceCents: null, stockKey: null });
}

type Candidate = Omit<CartAlternative, "differences" | "unitPrice" | "maxStock">;

/** Opções em estoque com o mesmo nome do item (só o nome conta; o resto pode mudar). */
export async function findAlternativesServer(
  line: CartLineInput & { unitPrice: number },
  userId: string | null,
): Promise<CartAlternative[]> {
  const candidates: Candidate[] = [];
  const isCard = !productPrefix(line.cardId) && !line.cardId.startsWith("accessory:");

  if (isCard) {
    const wanted = normalizeName(line.name);
    const { data, error } = await supabaseAdmin
      .from("cards").select(CARD_COLUMNS).ilike("name", nameLikePattern(line.name)).gt("stock", 0).order("id").limit(600);
    if (error) throw new Error(error.message);
    for (const r of (data ?? []) as CardRow[]) {
      if (normalizeName(r.name) !== wanted || isMagnet(r.finish) || r.id === TEST_ADMIN_CARD_ID) continue;
      const cardId = `${r.name}__${r.collection}__${r.card_number}`;
      candidates.push({
        id: variantCartId(cardId, r.finish, r.language, r.condition, r.finish === "Liga" ? r.liga_subcategory : null), cardId, name: r.name, image: r.image ?? "",
        collection: r.collection, number: r.card_number, finish: r.finish, language: r.language, condition: r.condition,
        ...(r.finish === "Liga" && r.liga_subcategory ? { ligaSubcategory: r.liga_subcategory } : {}),
      });
    }
  } else if (line.cardId.startsWith("accessory:")) {
    const { accessoryId } = parseAccessoryCartId(line.cardId);
    if (!UUID_RE.test(accessoryId)) return [];
    const { data: original } = await supabaseAdmin.from("accessories").select("title").eq("id", accessoryId).maybeSingle();
    const title = original?.title ?? line.name.split(" — ")[0] ?? line.name;
    const { data, error } = await supabaseAdmin
      .from("accessories").select("id, title, category, images, variants").eq("active", true)
      .ilike("title", nameLikePattern(title)).limit(100);
    if (error) throw new Error(error.message);
    for (const a of data ?? []) {
      if (normalizeName(a.title) !== normalizeName(title)) continue;
      const variants = parseVariants(a.variants);
      const base = { collection: "Acessório", number: "—", finish: a.category ?? "Acessório", language: "—", condition: "NM" };
      if (variants.length === 0) {
        const cardId = `accessory:${a.id}`;
        candidates.push({ id: cardId, cardId, name: a.title, image: a.images?.[0] ?? "", ...base });
      }
      for (const v of variants) {
        const cardId = `accessory:${a.id}:${v.id}`;
        candidates.push({ id: cardId, cardId, name: `${a.title} — ${v.name}`, image: v.images[0] ?? a.images?.[0] ?? "", ...base });
      }
    }
  } else {
    const prefix = productPrefix(line.cardId);
    if (!prefix) return [];
    const id = line.cardId.slice(prefix.length);
    if (!UUID_RE.test(id)) return [];
    const table = PRODUCT_TABLES[prefix];
    const { data: original } = await supabaseAdmin.from(table).select("title").eq("id", id).maybeSingle();
    const title = original?.title ?? line.name;
    if (prefix === "videogame:") {
      const { data, error } = await supabaseAdmin
        .from("videogames").select("id, title, images, platform, region, condition").eq("active", true)
        .ilike("title", nameLikePattern(title)).limit(100);
      if (error) throw new Error(error.message);
      for (const r of data ?? []) {
        if (normalizeName(r.title) !== normalizeName(title)) continue;
        const cardId = `videogame:${r.id}`;
        candidates.push({ id: cardId, cardId, name: r.title, image: r.images?.[0] ?? "", collection: "Videogame", number: "—", finish: r.platform ?? "—", language: r.region ?? "—", condition: r.condition ?? "NM" });
      }
    } else {
      const { data, error } = prefix === "sealed:"
        ? await supabaseAdmin.from("sealed_products").select("id, title, images").eq("active", true).eq("is_preorder", false).ilike("title", nameLikePattern(title)).limit(100)
        : await supabaseAdmin.from("panels").select("id, title, images").eq("active", true).ilike("title", nameLikePattern(title)).limit(100);
      if (error) throw new Error(error.message);
      const label = prefix === "sealed:" ? "Selado" : "Painel";
      for (const r of data ?? []) {
        if (normalizeName(r.title) !== normalizeName(title)) continue;
        const cardId = `${prefix}${r.id}`;
        candidates.push({ id: cardId, cardId, name: r.title, image: r.images?.[0] ?? "", collection: label, number: "—", finish: label, language: "—", condition: "NM" });
      }
    }
  }

  const unique = [...new Map(candidates.map((c) => [c.id, c])).values()].filter((c) => c.id !== line.id);
  if (unique.length === 0) return [];
  const checked = await checkCartLinesServer(unique, userId);
  const byId = new Map(checked.map((c) => [c.id, c]));
  const original = {
    collection: nfc(line.collection), number: nfc(line.number), finish: nfc(line.finish),
    language: nfc(line.language), condition: nfc(line.condition), unitPrice: line.unitPrice,
  };
  const options: CartAlternative[] = [];
  for (const c of unique) {
    const live = byId.get(c.id);
    if (!live || !live.available || live.available <= 0 || !live.priceCents) continue;
    const unitPrice = live.priceCents / 100;
    const differences = isCard
      ? describeDifferences(original, { ...c, unitPrice })
      : [c.name !== line.name ? "Outra variação" : null, priceDifference(line.unitPrice, unitPrice)].filter((d): d is string => !!d);
    options.push({ ...c, unitPrice, maxStock: live.available, differences });
  }
  return rankAlternatives(original, options).slice(0, 12);
}
