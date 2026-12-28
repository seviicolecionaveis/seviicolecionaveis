import { z } from "zod";
import {
  limitlessImageUrl,
  limitlessNumber,
  parseLimitlessNames,
  quotePageSize,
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
  const sets = z.array(z.object({ id: z.string(), name: z.string() })).parse(await tcgdex("sets"));
  const start = sets.findIndex((s) => s.id === "SM0");
  if (start < 0) throw new Error("Não foi possível identificar o início de Sun & Moon.");
  return sets.slice(start);
}
export async function japaneseSet(id: string) {
  const d = z
    .object({
      id: z.string(),
      name: z.string(),
      releaseDate: z.string(),
      serie: z.object({ id: z.string() }),
      cards: z.array(brief),
    })
    .parse(await tcgdex(`sets/${encodeURIComponent(id)}`));
  if (d.releaseDate < "2016-11-18") throw new Error("Escolha uma coleção a partir de Sun & Moon.");
  const names = await englishNames(d.id, d.cards);
  // A API omite `image` em várias coleções cujas artes existem no CDN: monta o endereço pela série.
  return {
    ...d,
    cards: d.cards.map((c) => ({
      id: c.id,
      localId: c.localId,
      name: names.get(c.localId) ?? c.name,
      nameJa: c.name,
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
export async function catalogPage(input: {
  set?: string;
  q?: string;
  category?: string;
  page?: number;
  per?: number;
}) {
  if (!input.set) return { cards: [] as JapaneseCard[], total: 0, setName: "" };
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
  const page = Math.max(1, input.page ?? 1);
  const per = quotePageSize(input.per);
  return {
    cards: cards.slice((page - 1) * per, page * per),
    total: cards.length,
    setName: set.name,
  };
}
