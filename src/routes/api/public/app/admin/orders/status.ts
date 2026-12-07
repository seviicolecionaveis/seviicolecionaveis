import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

// Admins do app (app_is_admin) avançam a etapa de separação/entrega de pedidos pagos.
// Usa a mesma regra do painel do site (e-mail ao cliente, rastreio, grupos).
const Body = z.object({
  orderId: z.string().uuid(),
  status: z.enum([
    "preparing",
    "separated",
    "shipped",
    "awaiting_pickup",
    "cards_pending_delivery",
    "delivered",
  ]),
  groupAll: z.boolean().optional(),
  trackingCode: z.string().trim().max(60).optional().nullable(),
  carrier: z.enum(["correios", "latam", "pickup"]).optional().nullable(),
  trackingUrl: z.string().trim().max(500).url().optional().nullable(),
});

export const Route = createFileRoute("/api/public/app/admin/orders/status")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { appRoute, authenticate, readBody, requireAppAdmin } =
          await import("@/lib/app-api.server");
        return appRoute(async () => {
          const auth = await authenticate(request);
          await requireAppAdmin(auth);
          const body = await readBody(request, Body);
          const { applyAdminOrderStatus } = await import("@/lib/admin-order-status.server");
          return applyAdminOrderStatus(
            auth.userId,
            {
              order_id: body.orderId,
              status: body.status,
              groupAll: body.groupAll,
              tracking_code: body.trackingCode,
              carrier: body.carrier,
              tracking_url: body.trackingUrl,
            },
            { appStaff: true },
          );
        });
      },
    },
  },
});
