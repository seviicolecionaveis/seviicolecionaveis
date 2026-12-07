import { createFileRoute } from "@tanstack/react-router";

// Cria o pedido (origin 'app') e devolve o QR do Pix. Mesmo código do checkout do site.
export const Route = createFileRoute("/api/public/app/orders/pix")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { appRoute, authenticate, readBody, AppCheckoutSchema, toSiteCheckout } =
          await import("@/lib/app-api.server");
        return appRoute(async () => {
          const { userId } = await authenticate(request);
          const body = await readBody(request, AppCheckoutSchema);
          const { PixInputSchema } = await import("@/utils/payments.schemas");
          const input = PixInputSchema.parse(await toSiteCheckout(body));
          const { createPixOrderServer } = await import("@/utils/payments.server");
          return createPixOrderServer(input, userId, "app");
        });
      },
    },
  },
});
