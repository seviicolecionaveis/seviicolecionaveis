import { z } from "zod";
import { Constants } from "@/integrations/supabase/types";
export const QUOTE_LIMIT = 10;
export const QUOTE_CATEGORIES = Constants.public.Enums.card_category;
export const quoteRequestSchema = z
  .object({
    name: z.string().trim().min(2).max(160),
    whatsapp: z
      .string()
      .transform((v) => v.replace(/\D/g, ""))
      .refine((v) => /^\d{10,15}$/.test(v), "Informe um WhatsApp válido com DDD."),
    trap: z.string().max(200).default(""),
    items: z
      .array(
        z.object({
          cardId: z
            .string()
            .regex(/^[A-Za-z0-9+-]+$/)
            .max(100),
          setId: z
            .string()
            .regex(/^[A-Za-z0-9+-]+$/)
            .max(50),
        }),
      )
      .min(1)
      .max(QUOTE_LIMIT),
  })
  .refine(
    (v) => new Set(v.items.map((i) => i.cardId)).size === v.items.length,
    "Não repita a mesma carta.",
  );
export type QuoteSelection = z.infer<typeof quoteRequestSchema>["items"][number] & {
  name: string;
  number: string;
  setName: string;
  image: string | null;
};
export type JapaneseSet = { id: string; name: string; officialCount?: number };
export type JapaneseCard = {
  id: string;
  /** Nome ocidental (inglês) quando conhecido; senão o nome japonês. */
  name: string;
  nameJa: string;
  localId: string;
  officialCount?: number;
  image: string | null;
  setId: string;
  setName: string;
};
/** Valor do filtro de coleção que busca em todas as coleções de uma vez. */
export const ALL_SETS = "all";
/** Usa o total impresso, não a quantidade de variantes ou cartas secretas. */
export function fullCardNumber(localId: string, officialCount?: number) {
  if (localId.includes("/") || !/^\d+$/.test(localId) || !officialCount || officialCount < 1)
    return localId;
  return `${localId}/${String(officialCount).padStart(localId.length, "0")}`;
}
/** Texto mínimo para buscar em todas as coleções, sem caracteres que alteram o filtro. */
export function allSetsQuery(q: string | undefined) {
  const clean = (q ?? "").replace(/[%_,()*\\"]/g, " ").replace(/\s+/g, " ").trim().slice(0, 60);
  return clean.length >= 2 ? clean : null;
}
export const QUOTE_PAGE_SIZES = [24, 60, 120, 240, 500] as const;
export const QUOTE_SORTS = { number: "Numeração", name: "Ordem alfabética (A–Z)" } as const;
export type QuoteSort = keyof typeof QUOTE_SORTS;
export const quoteSort = (v: unknown): QuoteSort => (v === "name" ? "name" : "number");
/** Ordena o catálogo por numeração (ordem natural) ou pelo nome exibido. */
export function sortQuoteCards<T extends { name: string; localId: string }>(cards: T[], sort: QuoteSort) {
  const by = (a: string, b: string) =>
    a.localeCompare(b, "en", { numeric: true, sensitivity: "base" });
  return [...cards].sort((a, b) =>
    sort === "name"
      ? by(a.name, b.name) || by(a.localId, b.localId)
      : by(a.localId, b.localId) || by(a.name, b.name),
  );
}
export const quotePageSize = (n: unknown) => QUOTE_PAGE_SIZES.find((v) => v === n) ?? 24;
/** Lê número → nome em inglês da lista traduzida de uma coleção japonesa no Limitless. */
export function parseLimitlessNames(html: string) {
  const names = new Map<string, string>();
  const row =
    /<td><a href="\/cards\/jp\/[^"/]+\/([^"?]+)\?translate=en">[^<]*<\/a><\/td>\s*<td><a [^>]*>([^<]*)<\/a><\/td>/g;
  for (const m of html.matchAll(row)) {
    const name = (m[2] ?? "")
      .replace(/&#0?39;|&apos;/g, "'")
      .replace(/&amp;/g, "&")
      .replace(/&quot;/g, '"')
      .trim();
    if (m[1] && name) names.set(m[1], name);
  }
  return names;
}
/** Numeração como o Limitless escreve: sem zeros à esquerda. */
export const limitlessNumber = (localId: string) =>
  /^\d+$/.test(localId) ? String(Number(localId)) : localId.trim();
export type QuoteItem = {
  id: string;
  card_id: string;
  card_name: string;
  set_id: string;
  set_name: string;
  card_number: string;
  image_url: string | null;
  finish: string;
  price_cents: number | null;
  unavailable: boolean;
  selected: boolean;
};
export type Quote = {
  id: string;
  created_at: string;
  customer_name: string;
  customer_whatsapp?: string;
  status: string;
  sent_at: string | null;
  expires_at: string | null;
  selected_at: string | null;
  order_id: string | null;
  items: QuoteItem[];
};
export function quoteStatus(q: Pick<Quote, "status" | "expires_at">, now = Date.now()) {
  return q.status === "quoted" && q.expires_at && Date.parse(q.expires_at) <= now
    ? "expired"
    : q.status;
}
export const QUOTE_STATUS_LABELS: Record<string, string> = {
  pending: "Pendente",
  quoted: "Cotada / Aguardando cliente",
  paid: "Confirmada / Paga",
  expired: "Expirada",
};
export const quoteCode = (id: string) => id.slice(0, 8).toUpperCase();
export const quoteMoney = (n: number) =>
  (n / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
export function selectedQuoteTotal(items: QuoteItem[], ids: string[]) {
  return items
    .filter((i) => ids.includes(i.id) && !i.unavailable && i.price_cents !== null)
    .reduce((t, i) => t + (i.price_cents ?? 0), 0);
}
export function quoteMessage(q: Quote, url: string) {
  return `Sevii Colecionáveis — Cotação #${quoteCode(q.id)}\nOlá, ${q.customer_name}!\n\n${q.items.map((i) => `${i.card_name} · ${i.set_id} #${i.card_number}: ${i.unavailable ? "Indisponível" : i.price_cents === null ? "Preço pendente" : quoteMoney(i.price_cents)}`).join("\n")}\n\nTotal das cartas disponíveis: ${quoteMoney(
    selectedQuoteTotal(
      q.items,
      q.items.map((i) => i.id),
    ),
  )}\n${q.expires_at ? `Válida até ${new Date(q.expires_at).toLocaleString("pt-BR", { timeZone: "America/Fortaleza" })} (24 horas após envio).` : "Validade ainda não iniciada."}\nSelecione as cartas desejadas e acompanhe: ${url}\nO pagamento exige login e concordância com os termos da encomenda.`;
}
const TCGDEX_ASSETS = "https://assets.tcgdex.net/ja/";
const LIMITLESS_ASSETS = "https://limitlesstcg.nyc3.cdn.digitaloceanspaces.com/tpc/";
const IMAGE_FILE = /\.(webp|png|jpe?g)$/i;
const enc = (v: string) => encodeURIComponent(v.trim());
/** Endereço base da TCGdex (sem qualidade/extensão) de uma carta japonesa. */
export function tcgdexCardBase(serieId: string, setId: string, localId: string) {
  return `${TCGDEX_ASSETS}${enc(serieId)}/${enc(setId)}/${enc(localId)}`;
}
/** O campo `image` da TCGdex é só a base: acrescenta qualidade e extensão sem duplicar. */
export function tcgdexImageUrl(image: unknown, quality: "high" | "low" = "high"): string | null {
  if (typeof image !== "string" || !image.startsWith(TCGDEX_ASSETS)) return null;
  const base = image.trim().replace(/\/+$/, "");
  return IMAGE_FILE.test(base) ? base : `${base}/${quality}.webp`;
}
/** Imagem japonesa no CDN público do Limitless (número sem zeros à esquerda). */
export function limitlessImageUrl(setId: string, localId: string, size: "SM" | "LG" = "LG") {
  const set = setId.replace(/[^A-Za-z0-9]/g, "");
  const number = limitlessNumber(localId);
  if (!set || !/^[A-Za-z0-9]+$/.test(number)) return null;
  return `${LIMITLESS_ASSETS}${set}/${set}_${number}_R_JP_${size}.png`;
}
/** Ordem de tentativa das imagens de uma carta; quando todas falham, a tela mostra o cartão substituto. */
export function cardImageCandidates(input: {
  src: string | null | undefined;
  setId?: string | undefined;
  number?: string | undefined;
  quality?: "high" | "low";
}): string[] {
  const quality = input.quality ?? "low";
  const out: string[] = [];
  const src = input.src?.trim() ?? "";
  // Limitless primeiro (cobre mais coleções); TCGdex fica como reserva.
  if (src.startsWith(LIMITLESS_ASSETS)) out.push(src);
  if (input.setId && input.number) {
    const limitless = limitlessImageUrl(input.setId, input.number, quality === "low" ? "SM" : "LG");
    if (limitless) out.push(limitless);
  }
  if (src.startsWith(TCGDEX_ASSETS)) {
    const base = src.replace(/\/+$/, "").replace(/\/(high|low)\.(webp|png|jpe?g)$/i, "");
    if (IMAGE_FILE.test(base)) out.push(base);
    else out.push(`${base}/${quality}.webp`, `${base}/high.png`);
  }
  return [...new Set(out)];
}

export const QUOTE_TERMS_VERSION = "2026-12-28";
export function quotePaymentAllowed(
  q: {
    status: string;
    expires_at: string | null;
    terms_version: string | null;
    terms_accepted_at: string | null;
  },
  now = Date.now(),
) {
  return (
    q.status === "quoted" &&
    !!q.expires_at &&
    Date.parse(q.expires_at) > now &&
    q.terms_version === QUOTE_TERMS_VERSION &&
    !!q.terms_accepted_at
  );
}
