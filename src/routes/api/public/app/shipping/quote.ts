import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

// Cotação de Correios/transportadoras e taxa de entrega em mãos para um endereço.
const Body = z.object({
  cep: z
    .string()
    .min(8)
    .max(10)
    .regex(/^[\d-]+$/),
  itemsCount: z.number().int().min(1).max(500).optional(),
  city: z.string().max(100).optional().nullable(),
  state: z.string().max(2).optional().nullable(),
  neighborhood: z.string().max(150).optional().nullable(),
});

export const Route = createFileRoute("/api/public/app/shipping/quote")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { appRoute, authenticate, readBody } = await import("@/lib/app-api.server");
        return appRoute(async () => {
          await authenticate(request);
          const body = await readBody(request, Body);
          const hd = await import("@/lib/hand-delivery");
          const address = {
            cep: body.cep,
            city: body.city,
            state: body.state,
            neighborhood: body.neighborhood,
          };
          const correiosBlocked = hd.isAracajuCep(body.cep);
          const { quoteShipping } = await import("@/lib/shipping-quotes.server");
          const result = correiosBlocked
            ? { quotes: [], error: null }
            : await quoteShipping(body.cep, body.itemsCount);
          return {
            ...result,
            correiosBlocked,
            correiosBlockedMessage: correiosBlocked ? hd.ARACAJU_NO_CORREIOS_MESSAGE : null,
            handDeliveryFeeCents: hd.handDeliveryFeeCents(address),
          };
        });
      },
    },
  },
});
