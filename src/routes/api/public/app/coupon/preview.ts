import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

const Body = z.object({
  code: z.string().trim().min(1).max(60),
  subtotalCents: z.number().int().min(0).max(100_000_000),
  firstPurchaseEligibleCents: z.number().int().min(0).max(100_000_000).optional(),
});

export const Route = createFileRoute("/api/public/app/coupon/preview")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { appRoute, authenticate, readBody } = await import("@/lib/app-api.server");
        return appRoute(async () => {
          const { userId } = await authenticate(request);
          const body = await readBody(request, Body);
          const { previewCouponServer } = await import("@/utils/payments.server");
          return previewCouponServer(userId, body.code, body.subtotalCents, body.firstPurchaseEligibleCents);
        });
      },
    },
  },
});
