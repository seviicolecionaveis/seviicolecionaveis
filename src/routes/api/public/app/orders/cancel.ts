import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

// Cliente pede o cancelamento (mesma regra do site: só pedidos pendentes ou pagos).
const Body = z.object({ orderId: z.string().uuid() });

export const Route = createFileRoute("/api/public/app/orders/cancel")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { appRoute, authenticate, readBody } = await import("@/lib/app-api.server");
        return appRoute(async () => {
          const { userId } = await authenticate(request);
          const body = await readBody(request, Body);
          const { requestCancellationFor } =
            await import("@/lib/order-cancellation-request.server");
          return requestCancellationFor(userId, body.orderId);
        });
      },
    },
  },
});
