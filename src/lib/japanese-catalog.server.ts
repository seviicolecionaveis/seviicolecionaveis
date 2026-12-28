import { z } from "zod";
import {
  ALL_SETS,
  allSetsQuery,
  limitlessImageUrl,
  limitlessNumber,
  parseLimitlessNames,
  quotePageSize,
  quoteSort,
  sortQuoteCards,
  tcgdexCardBase,
  tcgdexImageUrl,
  type JapaneseCard,
  type JapaneseSet,
} from "./japanese-quotes";
const brief = z.object({
  id: z.string(),
  name: z.string(),
  localId: z.string(),
  image: z.string().optional(),
});
export async function tcgdex(path: string): Promise<unknown> {
  const r = await fetch(`https://api.tcgdex.net/v2/ja/${path}`, {
    signal: AbortSignal.timeout(15000),
  });
  if (!r.ok) throw new Error("O catálogo japonês está indisponível. Tente novamente.");
  return r.json();
}
export async function japaneseSets(): Promise<JapaneseSet[]> {
  const [sets, names] = await Promise.all([japaneseSetsRaw(), setNames()]);
  return sets.map((s) => ({ ...s, name: names.get(s.id) ?? s.name }));
}
/** Coleções da TCGdex de Sun & Moon em diante, com o nome original em japonês. */
export async function japaneseSetsRaw(): Promise<JapaneseSet[]> {
  const raw = z.array(z.object({
    id: z.string(), name: z.string(),
    cardCount: z.object({ official: z.number() }).optional(),
  })).parse(await tcgdex("sets"));
  const sets = raw.map((s) => ({ id: s.id, name: s.name, officialCount: s.cardCount?.official ?? 0 }));
  const start = sets.findIndex((s) => s.id === "SM0");
  if (start < 0) throw new Error("Não foi possível identificar o início de Sun & Moon.");
  return sets.slice(start);
}
/** Nomes em inglês das coleções guardados no site; vazio quando a leitura falha. */
async function setNames(id?: string) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const query = supabaseAdmin.from("japanese_set_names").select("set_id,name_en");
  const { data } = await (id ? query.eq("set_id", id) : query.order("set_id").limit(1000));
  return new Map((data ?? []).map((r) => [r.set_id, r.name_en]));
}
/** Código da coleção → nome em inglês, lido da lista de coleções japonesas do Limitless. */
export async function limitlessSetNames() {
  const names = new Map<string, string>();
  try {
    const r = await fetch("https://limitlesstcg.com/cards/jp", {
      headers: { "User-Agent": "Mozilla/5.0 (SeviiColecionaveis)" },
      signal: AbortSignal.timeout(10000),
    });
    if (!r.ok) return names;
    const row =
      /<td><a href="\/cards\/jp\/([^"]+)"><img class="set"[^>]*>\s*([^<]*?)\s*<span class="code annotation">/g;
    for (const m of (await r.text()).matchAll(row)) {
      const name = (m[2] ?? "").replace(/&#0?39;/g, "'").replace(/&amp;/g, "&").trim();
      if (m[1] && name) names.set(m[1].toLowerCase(), name);
    }
  } catch {
    // sem nomes novos nesta tentativa
  }
  return names;
}
export async function japaneseSet(id: string) {
  const d = z
    .object({
      id: z.string(),
      name: z.string(),
      releaseDate: z.string(),
      serie: z.object({ id: z.string() }),
      cardCount: z.object({ official: z.number() }).optional(),
      cards: z.array(brief),
    })
    .parse(await tcgdex(`sets/${encodeURIComponent(id)}`));
  if (d.releaseDate < "2016-11-18") throw new Error("Escolha uma coleção a partir de Sun & Moon.");
  const [names, sets] = await Promise.all([englishNames(d.id, d.cards), setNames(d.id)]);
  // A API omite `image` em várias coleções cujas artes existem no CDN: monta o endereço pela série.
  return {
    ...d,
    name: sets.get(d.id) ?? d.name,
    cards: d.cards.map((c) => ({
      id: c.id,
      localId: c.localId,
      officialCount: d.cardCount?.official ?? 0,
      name: names.get(c.localId) ?? c.name,
      nameJa: c.name,
      setId: d.id,
      setName: sets.get(d.id) ?? d.name,
      image: tcgdexImageUrl(c.image ?? tcgdexCardBase(d.serie.id, d.id, c.localId), "low"),
    })),
  };
}
/** Nomes em inglês já guardados no dicionário do site para uma coleção. */
async function storedNames(setId: string) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const names = new Map<string, string>();
  for (let from = 0; ; ) {
    const { data, error } = await supabaseAdmin
      .from("japanese_card_names")
      .select("local_id,name_en")
      .eq("set_id", setId)
      .order("local_id")
      .range(from, from + 999);
    if (error || !data.length) break;
    for (const r of data) names.set(r.local_id, r.name_en);
    from += data.length;
  }
  return names;
}
/** Lista traduzida do Limitless, por numeração; vazia quando a consulta falha. */
export async function limitlessNames(setId: string) {
  try {
    const id = setId.replace(/[^A-Za-z0-9]/g, "");
    const r = await fetch(`https://limitlesstcg.com/cards/jp/${id}?display=list&translate=en`, {
      headers: { "User-Agent": "Mozilla/5.0 (SeviiColecionaveis)" },
      signal: AbortSignal.timeout(10000),
    });
    return r.ok ? parseLimitlessNames(await r.text()) : new Map<string, string>();
  } catch {
    return new Map<string, string>();
  }
}
/** Dicionário do site primeiro; coleções ainda não sincronizadas consultam o Limitless na hora. */
async function englishNames(setId: string, cards: { localId: string }[]) {
  const names = await storedNames(setId);
  if (cards.length && cards.every((c) => !names.has(c.localId))) {
    const live = await limitlessNames(setId);
    for (const c of cards) {
      const name = live.get(limitlessNumber(c.localId));
      if (name) names.set(c.localId, name);
    }
  }
  return names;
}
async function imageExists(url: string) {
  try {
    const r = await fetch(url, { method: "HEAD", signal: AbortSignal.timeout(6000) });
    return r.ok ? true : r.status === 404 || r.status === 403 ? false : null;
  } catch {
    return null;
  }
}
/** Endereço a gravar na cotação: Limitless primeiro, senão TCGdex em alta; nulo quando nenhuma fonte tem a arte. */
export async function storedCardImage(serieId: string, setId: string, localId: string) {
  const limitless = limitlessImageUrl(setId, localId, "LG");
  if (limitless && (await imageExists(limitless)) === true) return limitless;
  const tcgdex = `${tcgdexCardBase(serieId, setId, localId)}/high.webp`;
  return (await imageExists(tcgdex)) === false ? null : tcgdex;
}
export async function categoryIds(setId: string, category: string) {
  const map: Record<string, string> = {
    Pokémon: "Pokemon",
    Treinador: "Trainer",
    Energia: "Energy",
  };
  const ids: string[] = [];
  for (let page = 1; page <= 20; page++) {
    const qs = new URLSearchParams({
      "set.id": setId,
      category: map[category] ?? "",
      "pagination:page": String(page),
      "pagination:itemsPerPage": "100",
    });
    const rows = z.array(z.object({ id: z.string() })).parse(await tcgdex(`cards?${qs}`));
    if (!rows.length) return ids;
    ids.push(...rows.map((c) => c.id));
  }
  throw new Error("A coleção excedeu o limite de consulta. Escolha outra coleção.");
}
/** Busca por nome (inglês ou japonês) no dicionário do site, em todas as coleções de uma vez. */
async function searchAllSets(input: { q?: string; page?: number; per?: number; sort?: string }) {
  const setName = "Todas as coleções";
  const q = allSetsQuery(input.q);
  // Sem texto: lista o catálogo inteiro. Texto curto demais continua sem resultado.
  if (!q && (input.q ?? "").trim()) return { cards: [] as JapaneseCard[], total: 0, setName };
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const page = Math.max(1, input.page ?? 1);
  const per = quotePageSize(input.per);
  const all = supabaseAdmin
    .from("japanese_card_names")
    .select("set_id,local_id,name_ja,name_en", { count: "exact" });
  const base = q ? all.or(`name_en.ilike.%${q}%,name_ja.ilike.%${q}%`) : all;
  const ordered =
    quoteSort(input.sort) === "name"
      ? base.order("name_en").order("set_id").order("local_id")
      : base.order("set_id").order("local_id");
  const [{ data, count, error }, sets] = await Promise.all([
    ordered.range((page - 1) * per, page * per - 1),
    japaneseSets(),
  ]);
  if (error) throw new Error("Não foi possível buscar em todas as coleções. Tente novamente.");
  const byId = new Map(sets.map((s) => [s.id, s]));
  return {
    cards: data.map((r) => ({
      id: `${r.set_id}-${r.local_id}`,
      name: r.name_en,
      nameJa: r.name_ja,
      localId: r.local_id,
      officialCount: byId.get(r.set_id)?.officialCount ?? 0,
      image: null,
      setId: r.set_id,
      setName: byId.get(r.set_id)?.name ?? r.set_id,
    })),
    total: count ?? data.length,
    setName,
  };
}
export async function catalogPage(input: {
  set?: string;
  q?: string;
  category?: string;
  page?: number;
  per?: number;
  sort?: string;
}) {
  if (!input.set) return { cards: [] as JapaneseCard[], total: 0, setName: "" };
  if (input.set === ALL_SETS) return searchAllSets(input);
  const set = await japaneseSet(input.set);
  let cards = set.cards;
  const q = (input.q ?? "").toLocaleLowerCase().trim();
  if (q)
    cards = cards.filter(
      (c) =>
        c.name.toLocaleLowerCase().includes(q) ||
        c.nameJa.toLocaleLowerCase().includes(q) ||
        c.localId.toLocaleLowerCase().includes(q),
    );
  if (input.category) {
    const ids = new Set(await categoryIds(input.set, input.category));
    cards = cards.filter((c) => ids.has(c.id));
  }
  cards = sortQuoteCards(cards, quoteSort(input.sort));
  const page = Math.max(1, input.page ?? 1);
  const per = quotePageSize(input.per);
  return {
    cards: cards.slice((page - 1) * per, page * per),
    total: cards.length,
    setName: set.name,
  };
}
