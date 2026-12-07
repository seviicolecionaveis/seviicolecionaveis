import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

const Body = z.object({ orderId: z.string().uuid() });

export const Route = createFileRoute("/api/public/app/orders/pix-status")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { appRoute, authenticate, readBody } = await import("@/lib/app-api.server");
        return appRoute(async () => {
          const { userId } = await authenticate(request);
          const body = await readBody(request, Body);
          const { checkPixOrderStatusServer } = await import("@/utils/payments.server");
          return checkPixOrderStatusServer(body.orderId, userId);
        });
      },
    },
  },
});
