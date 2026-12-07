import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const QuoteInputSchema = z.object({
  destinationCep: z.string().min(8).max(10).regex(/^[\d-]+$/),
  itemsCount: z.number().int().min(1).max(500).optional(),
});

export const getShippingQuotes = createServerFn({ method: "POST" })
  .inputValidator((data: unknown) => QuoteInputSchema.parse(data))
  .handler(async ({ data }) => {
    const { quoteShipping } = await import("@/lib/shipping-quotes.server");
    return quoteShipping(data.destinationCep, data.itemsCount);
  });
