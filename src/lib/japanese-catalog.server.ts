import { z } from "zod";
import { limitlessImageUrl, tcgdexCardBase, tcgdexImageUrl, type JapaneseCard, type JapaneseSet } from "./japanese-quotes";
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
  // A API omite `image` em várias coleções cujas artes existem no CDN: monta o endereço pela série.
  return {
    ...d,
    cards: d.cards.map((c) => ({
      ...c,
      image: tcgdexImageUrl(c.image ?? tcgdexCardBase(d.serie.id, d.id, c.localId), "low"),
    })),
  };
}
async function imageExists(url: string) {
  try {
    const r = await fetch(url, { method: "HEAD", signal: AbortSignal.timeout(6000) });
    return r.ok ? true : r.status === 404 || r.status === 403 ? false : null;
  } catch {
    return null;
  }
}
/** Endereço a gravar na cotação: TCGdex em alta, senão Limitless; nulo quando nenhuma fonte tem a arte. */
export async function storedCardImage(serieId: string, setId: string, localId: string) {
  const primary = `${tcgdexCardBase(serieId, setId, localId)}/high.webp`;
  const found = await imageExists(primary);
  if (found !== false) return primary;
  const fallback = limitlessImageUrl(setId, localId, "LG");
  return fallback && (await imageExists(fallback)) === true ? fallback : null;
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
}) {
  if (!input.set) return { cards: [] as JapaneseCard[], total: 0, setName: "" };
  const set = await japaneseSet(input.set);
  let cards = set.cards;
  const q = (input.q ?? "").toLocaleLowerCase().trim();
  if (q)
    cards = cards.filter(
      (c) => c.name.toLocaleLowerCase().includes(q) || c.localId.toLocaleLowerCase().includes(q),
    );
  if (input.category) {
    const ids = new Set(await categoryIds(input.set, input.category));
    cards = cards.filter((c) => ids.has(c.id));
  }
  const page = Math.max(1, input.page ?? 1);
  return { cards: cards.slice((page - 1) * 24, page * 24), total: cards.length, setName: set.name };
}
