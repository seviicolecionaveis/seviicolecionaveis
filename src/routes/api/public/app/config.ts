import { createFileRoute } from "@tanstack/react-router";

// Configuração pública do checkout para o app (sem login).
export const Route = createFileRoute("/api/public/app/config")({
  server: {
    handlers: {
      GET: async () => {
        const { appRoute, scheduleAvailability } = await import("@/lib/app-api.server");
        return appRoute(async () => {
          const { getMercadoPagoPublicKeyServer } = await import("@/lib/mercadopago.server");
          const { PIX_DISCOUNT_PERCENT } = await import("@/utils/payments.server");
          const hd = await import("@/lib/hand-delivery");
          const { HAND_DELIVERY_PIX_KEY, STORE_WHATSAPP } = await import("@/lib/scheduling");
          const { ACTIVE_PICKUP_POINTS } = await import("@/lib/pickup-points");
          const loyalty = await import("@/lib/loyalty");
          return {
            mercadoPagoPublicKey: getMercadoPagoPublicKeyServer(),
            pixDiscountPercent: PIX_DISCOUNT_PERCENT,
            pickupPoints: ACTIVE_PICKUP_POINTS.map((id) => ({
              id,
              label:
                id === "aeroporto"
                  ? "Aeroporto — Av. Silvério Leite Fontes, 1128, Palm Ville Residence"
                  : id,
            })),
            handDelivery: {
              aracajuFeeCents: hd.HAND_DELIVERY_FEE_ARACAJU_CENTS,
              metroFeeCents: hd.HAND_DELIVERY_FEE_METRO_CENTS,
              pixKey: HAND_DELIVERY_PIX_KEY,
              areaMessage: hd.HAND_DELIVERY_AREA_MESSAGE,
            },
            aracajuNoCorreiosMessage: hd.ARACAJU_NO_CORREIOS_MESSAGE,
            storeWhatsapp: STORE_WHATSAPP,
            loyalty: {
              reaisPerPoint: loyalty.REAIS_PER_POINT,
              pointsPerRedeemBlock: loyalty.POINTS_PER_REDEEM_BLOCK,
              centsPerRedeemBlock: loyalty.CENTS_PER_REDEEM_BLOCK,
              minRedeemPoints: loyalty.MIN_REDEEM_POINTS,
              signupBonusPoints: loyalty.SIGNUP_BONUS_POINTS,
              birthdayBonusPoints: loyalty.BIRTHDAY_BONUS_POINTS,
              expirationMonths: loyalty.EXPIRATION_MONTHS,
              tiers: loyalty.TIERS,
            },
            schedule: await scheduleAvailability(),
          };
        });
      },
    },
  },
});
