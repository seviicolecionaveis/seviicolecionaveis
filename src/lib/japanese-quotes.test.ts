import { keepQuoteOrderOpen } from "./quote-order-rules";
import { describe, it, expect } from "vitest";
import {
  quoteRequestSchema,
  quoteStatus,
  selectedQuoteTotal,
  quoteMessage,
  allSetsQuery,
  fullCardNumber,
  cardImageCandidates,
  limitlessNumber,
  parseLimitlessNames,
  quotePageSize,
  quoteSort,
  sortQuoteCards,
  tcgdexCardBase,
  tcgdexImageUrl,
  quotePaymentAllowed,
  type QuoteItem,
  type Quote,
} from "./japanese-quotes";
const item = (id: string, price: number | null, unavailable = false): QuoteItem => ({
  id,
  card_id: id,
  card_name: "ピカチュウ",
  set_id: "SM1S",
  set_name: "Sun",
  card_number: "001",
  image_url: null,
  finish: "Foil",
  price_cents: price,
  unavailable,
  selected: false,
});
describe("Japanese quotations", () => {
  it("shows each collection's printed denominator, including secret cards", () => {
    expect(fullCardNumber("001", 100)).toBe("001/100");
    expect(fullCardNumber("001", 60)).toBe("001/060");
    expect(fullCardNumber("073", 60)).toBe("073/060");
    expect(fullCardNumber("001", 165)).toBe("001/165");
    expect(fullCardNumber("001", 0)).toBe("001");
    expect(fullCardNumber("001")).toBe("001");
    expect(fullCardNumber("PSY", 60)).toBe("PSY");
    expect(fullCardNumber("001/100", 100)).toBe("001/100");
  });
  it("keeps a rejected payment attempt retryable within the quote validity only", () => {
    const q = { status: "quoted", expires_at: "2026-12-29T20:00:00Z" };
    expect(keepQuoteOrderOpen("quote", q, Date.parse("2026-12-29T19:00:00Z"))).toBe(true);
    expect(keepQuoteOrderOpen("quote", q, Date.parse(q.expires_at))).toBe(false);
    expect(keepQuoteOrderOpen("site", q, Date.parse("2026-12-29T19:00:00Z"))).toBe(false);
  });
  const request = {
    name: "Cliente Teste",
    whatsapp: "79 99999-9999",
    items: Array.from({ length: 10 }, (_, i) => ({
      cardId: `SM1S-${i}`,
      setId: "SM1S",
      finish: "Foil",
    })),
  };
  it("accepts 10 cards and refuses an eleventh", () => {
    expect(quoteRequestSchema.safeParse(request).success).toBe(true);
    expect(
      quoteRequestSchema.safeParse({
        ...request,
        items: [...request.items, { cardId: "SM1S-11", setId: "SM1S", finish: "Foil" }],
      }).success,
    ).toBe(false);
  });
  it("does not accept duplicate variants", () =>
    expect(
      quoteRequestSchema.safeParse({ ...request, items: [request.items[0], request.items[0]] })
        .success,
    ).toBe(false));
  it("requires a customer name and a valid WhatsApp", () => {
    expect(quoteRequestSchema.safeParse({ ...request, name: "", whatsapp: "123" }).success).toBe(
      false,
    );
  });
  it("totals only selected available priced cards in cents", () =>
    expect(
      selectedQuoteTotal(
        [item("a", 499), item("b", 999), item("c", 250, true), item("d", null)],
        ["a", "c", "d"],
      ),
    ).toBe(499));
  it("expires at the exact end of the 24h validity", () => {
    const q = { status: "quoted", expires_at: "2026-12-29T20:00:00Z" };
    expect(quoteStatus(q, Date.parse("2026-12-29T19:59:59Z"))).toBe("quoted");
    expect(quoteStatus(q, Date.parse(q.expires_at))).toBe("expired");
  });
  it("pending requests are not expired before they are quoted", () =>
    expect(quoteStatus({ status: "pending", expires_at: null }, Date.parse("2027-01-01"))).toBe(
      "pending",
    ));
  it("payment requires real terms acceptance and a valid quote", () => {
    const q = {
      status: "quoted",
      expires_at: "2026-12-29T20:00:00Z",
      terms_version: "2026-12-28",
      terms_accepted_at: "2026-12-28T20:00:00Z",
    };
    expect(quotePaymentAllowed(q, Date.parse("2026-12-29T19:59:59Z"))).toBe(true);
    expect(
      quotePaymentAllowed({ ...q, terms_accepted_at: null }, Date.parse("2026-12-29T19:59:59Z")),
    ).toBe(false);
    expect(quotePaymentAllowed(q, Date.parse(q.expires_at))).toBe(false);
  });
  it("adds quality and extension to TCGdex image bases without duplicating", () => {
    expect(tcgdexImageUrl(undefined)).toBeNull();
    expect(tcgdexImageUrl("https://assets.tcgdex.net/en/sm/sm1/1")).toBeNull();
    expect(tcgdexImageUrl("https://assets.tcgdex.net/ja/SV/SV2a/001")).toBe(
      "https://assets.tcgdex.net/ja/SV/SV2a/001/high.webp",
    );
    expect(tcgdexImageUrl("https://assets.tcgdex.net/ja/SV/SV2a/001/", "low")).toBe(
      "https://assets.tcgdex.net/ja/SV/SV2a/001/low.webp",
    );
    expect(tcgdexImageUrl("https://assets.tcgdex.net/ja/SV/SV2a/001/high.webp")).toBe(
      "https://assets.tcgdex.net/ja/SV/SV2a/001/high.webp",
    );
    expect(tcgdexImageUrl("https://assets.tcgdex.net/ja/SV/SV2a/001/high.png", "low")).toBe(
      "https://assets.tcgdex.net/ja/SV/SV2a/001/high.png",
    );
    expect(tcgdexCardBase("SM", "SM1S", "001")).toBe("https://assets.tcgdex.net/ja/SM/SM1S/001");
  });
  it("tries Limitless first, then TCGdex, and nothing when no source is known", () => {
    expect(
      cardImageCandidates({
        src: "https://assets.tcgdex.net/ja/SM/SM1S/001/high.webp",
        setId: "SM1S",
        number: "001",
      }),
    ).toEqual([
      "https://limitlesstcg.nyc3.cdn.digitaloceanspaces.com/tpc/SM1S/SM1S_1_R_JP_SM.png",
      "https://assets.tcgdex.net/ja/SM/SM1S/001/low.webp",
      "https://assets.tcgdex.net/ja/SM/SM1S/001/high.png",
    ]);
    expect(cardImageCandidates({ src: null, setId: "SV-P", number: "012", quality: "high" })).toEqual([
      "https://limitlesstcg.nyc3.cdn.digitaloceanspaces.com/tpc/SVP/SVP_12_R_JP_LG.png",
    ]);
    expect(cardImageCandidates({ src: "http://exemplo.com/a.png" })).toEqual([]);
  });
  it("reads English names by number from the translated Limitless list", () => {
    const html = `<tr><td><a href="/cards/jp/M1L/91?translate=en">91</a></td>
      <td><a href="/cards/jp/M1L/91?translate=en">Lillie&#039;s Determination</a></td></tr>
      <tr><td><a href="/cards/jp/M1L/92">92</a></td><td><a href="/cards/jp/M1L/92">メガルカリオex</a></td></tr>`;
    expect([...parseLimitlessNames(html)]).toEqual([["91", "Lillie's Determination"]]);
    expect(limitlessNumber("001")).toBe("1");
    expect(limitlessNumber("PSY")).toBe("PSY");
  });
  it("offers up to 500 cards per page and falls back to 24", () => {
    expect(quotePageSize(500)).toBe(500);
    expect(quotePageSize(501)).toBe(24);
    expect(quotePageSize(undefined)).toBe(24);
  });
  it("sorts the catalog by number or alphabetically", () => {
    const cards = [
      { name: "Venusaur ex", localId: "003" },
      { name: "Bulbasaur", localId: "010" },
      { name: "abra", localId: "002" },
    ];
    expect(sortQuoteCards(cards, "number").map((c) => c.localId)).toEqual(["002", "003", "010"]);
    expect(sortQuoteCards(cards, "name").map((c) => c.name)).toEqual([
      "abra",
      "Bulbasaur",
      "Venusaur ex",
    ]);
    expect(quoteSort("qualquer")).toBe("number");
  });
  it("requires at least 2 safe characters to search every collection", () => {
    expect(allSetsQuery("  Pikachu ")).toBe("Pikachu");
    expect(allSetsQuery("a")).toBeNull();
    expect(allSetsQuery("%,()")).toBeNull();
    expect(allSetsQuery("Mr. Mime,name_en.ilike.%")).toBe("Mr. Mime name en.ilike.");
  });
  it("WhatsApp total excludes unavailable cards", () => {
    const q: Quote = {
      id: "a0000000-0000-4000-8000-000000000000",
      created_at: "2026-12-28",
      customer_name: "Teste",
      status: "quoted",
      sent_at: null,
      expires_at: "2026-12-29T20:00:00Z",
      selected_at: null,
      order_id: null,
      items: [item("a", 499), item("b", 999, true)],
    };
    expect(quoteMessage(q, "https://example.com")).toContain("R$ 4,99");
    expect(quoteMessage(q, "https://example.com")).toContain("Indisponível");
  });
});
