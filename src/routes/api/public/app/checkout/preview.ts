import { createFileRoute } from "@tanstack/react-router";

// Prévia dos valores (Pix e cartão) sem criar pedido.
export const Route = createFileRoute("/api/public/app/checkout/preview")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { appRoute, authenticate, readBody, AppCheckoutSchema, toSiteCheckout } =
          await import("@/lib/app-api.server");
        return appRoute(async () => {
          const { userId } = await authenticate(request);
          const body = await readBody(request, AppCheckoutSchema);
          const { previewCheckoutTotalsServer } = await import("@/utils/payments.server");
          return previewCheckoutTotalsServer(await toSiteCheckout(body), userId);
        });
      },
    },
  },
});
