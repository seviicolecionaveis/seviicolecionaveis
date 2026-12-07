import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const getMyLoyaltyStatus = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { loyaltyStatusFor } = await import("./loyalty-status.server");
    return loyaltyStatusFor(context.userId);
  });

/** Regras de fidelidade em vigor (públicas: valores, níveis, bônus e validade). */
export const getLoyaltyRulesPublic = createServerFn({ method: "GET" }).handler(async () => {
  const { getLoyaltyRules } = await import("./loyalty-rules.server");
  return getLoyaltyRules();
});

export const previewPointsRedemption = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) =>
    z
      .object({
        points: z.number().int().min(0).max(10_000_000),
        maxDiscountableCents: z.number().int().min(0).max(100_000_000),
      })
      .parse(data),
  )
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { normalizeRedeemPoints, pointsToDiscountCents } = await import("./loyalty");
    const { data: balRow } = await supabaseAdmin
      .rpc("user_points_balance", { _user_id: context.userId });
    const balance = Number(balRow ?? 0);
    const { getLoyaltyRules } = await import("./loyalty-rules.server");
    const rules = await getLoyaltyRules();
    const points = normalizeRedeemPoints(data.points, balance, data.maxDiscountableCents, rules);
    return {
      balance,
      points,
      discountCents: pointsToDiscountCents(points, rules),
    };
  });
