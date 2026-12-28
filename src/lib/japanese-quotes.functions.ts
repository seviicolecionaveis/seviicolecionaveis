import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { quoteRequestSchema, QUOTE_CATEGORIES } from "./japanese-quotes";
export const getJapaneseSets = createServerFn({ method: "GET" }).handler(async () => {
  const { japaneseSets } = await import("./japanese-catalog.server");
  return japaneseSets();
});
export const getJapaneseCards = createServerFn({ method: "GET" })
  .inputValidator((v: unknown) =>
    z
      .object({
        set: z
          .string()
          .regex(/^[A-Za-z0-9+-]+$/)
          .optional(),
        q: z.string().max(100).optional(),
        category: z.enum(QUOTE_CATEGORIES).optional(),
        page: z.number().int().min(1).max(100).optional(),
        per: z.number().int().optional(),
        sort: z.string().max(20).optional(),
      })
      .parse(v),
  )
  .handler(async ({ data }) => {
    const { catalogPage } = await import("./japanese-catalog.server");
    return catalogPage(data);
  });
export const submitJapaneseQuote = createServerFn({ method: "POST" })
  .inputValidator((v: unknown) => quoteRequestSchema.parse(v))
  .handler(async ({ data }) => {
    const { submitQuote } = await import("./japanese-quotes.server");
    return submitQuote(data);
  });
const access = z.object({ id: z.string().uuid(), token: z.string().regex(/^[a-f0-9]{64}$/) });
export const readJapaneseQuote = createServerFn({ method: "POST" })
  .inputValidator((v: unknown) => access.parse(v))
  .handler(async ({ data }) => {
    const { readQuote } = await import("./japanese-quotes.server");
    return readQuote(data.id, data.token);
  });
export const selectJapaneseQuote = createServerFn({ method: "POST" })
  .inputValidator((v: unknown) =>
    access.extend({ ids: z.array(z.string().uuid()).min(1).max(10) }).parse(v),
  )
  .handler(async ({ data }) => {
    const { selectQuote } = await import("./japanese-quotes.server");
    return selectQuote(data);
  });
export const listJapaneseQuotes = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((v: unknown) =>
    z
      .object({
        status: z.string().optional(),
        page: z.number().int().min(1).max(10000).default(1),
      })
      .parse(v),
  )
  .handler(async ({ data, context }) => {
    const { listQuotes } = await import("./japanese-quotes.server");
    return listQuotes(context, data);
  });
export const adminJapaneseQuote = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((v: unknown) => z.object({ id: z.string().uuid() }).parse(v))
  .handler(async ({ data, context }) => {
    const { adminQuote } = await import("./japanese-quotes.server");
    return adminQuote(context, data.id);
  });
export const syncJapaneseCardNames = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { syncJapaneseNames } = await import("./japanese-quotes.server");
    return syncJapaneseNames(context);
  });
export const refreshJapaneseQuoteImages = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { refreshQuoteImages } = await import("./japanese-quotes.server");
    return refreshQuoteImages(context);
  });
export const priceJapaneseQuote = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((v: unknown) =>
    z
      .object({
        id: z.string().uuid(),
        send: z.boolean(),
        items: z
          .array(
            z.object({
              id: z.string().uuid(),
              price_cents: z.number().int().min(1).max(100000000).nullable(),
              unavailable: z.boolean(),
            }),
          )
          .min(1)
          .max(10),
      })
      .parse(v),
  )
  .handler(async ({ data, context }) => {
    const { priceQuote } = await import("./japanese-quotes.server");
    return priceQuote(context, data);
  });
export const linkJapaneseQuote = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((v: unknown) => z.object({ id: z.string().uuid() }).parse(v))
  .handler(async ({ data, context }) => {
    const { quoteLink } = await import("./japanese-quotes.server");
    return quoteLink(context, data.id);
  });

export const checkoutJapaneseQuote = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((v: unknown) =>
    access
      .extend({
        ids: z.array(z.string().uuid()).min(1).max(10),
        agreed: z.literal(true),
        termsVersion: z.literal("2026-12-28"),
      })
      .parse(v),
  )
  .handler(async ({ data, context }) => {
    const { checkoutQuote } = await import("./japanese-quotes.server");
    return checkoutQuote(context, data);
  });
