import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

// Cria o pedido (origin 'app') e cobra o cartão. O token do cartão vem do
// formulário oficial do Mercado Pago (página /app/cartao); o número do cartão
// nunca passa pelo app nem por este servidor.
export const Route = createFileRoute("/api/public/app/orders/card")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { appRoute, authenticate, readBody, AppCheckoutSchema, toSiteCheckout } =
          await import("@/lib/app-api.server");
        return appRoute(async () => {
          const { userId } = await authenticate(request);
          const body = await readBody(
            request,
            AppCheckoutSchema.extend({
              card: z.object({
                token: z.string().min(5).max(200),
                paymentMethodId: z.string().min(1).max(50),
                issuerId: z.string().max(50).optional().nullable(),
                installments: z.number().int().min(1).max(12),
                payerEmail: z.string().email().max(200).optional().nullable(),
                payerCpf: z.string().max(20).optional().nullable(),
              }),
            }),
          );
          const { CardInputSchema } = await import("@/utils/payments.schemas");
          const input = CardInputSchema.parse({
            ...(await toSiteCheckout(body)),
            card: body.card,
            saveCard: false,
          });
          const { createCardOrderServer } = await import("@/utils/payments.server");
          return createCardOrderServer(input, userId, "app");
        });
      },
    },
  },
});
