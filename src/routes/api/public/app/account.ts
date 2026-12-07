import { createFileRoute } from "@tanstack/react-router";

// Pontos de fidelidade e saldo na conta do cliente logado.
export const Route = createFileRoute("/api/public/app/account")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const { appRoute, authenticate } = await import("@/lib/app-api.server");
        return appRoute(async () => {
          const { userId, supabase } = await authenticate(request);
          const { loyaltyStatusFor } = await import("@/lib/loyalty-status.server");
          const [loyalty, credit] = await Promise.all([
            loyaltyStatusFor(userId),
            supabase
              .from("customer_credit_accounts")
              .select("balance_cents, reserved_cents")
              .eq("user_id", userId)
              .maybeSingle(),
          ]);
          if (credit.error) throw new Error("Não foi possível carregar o saldo.");
          const balanceCents = credit.data?.balance_cents ?? 0;
          const reservedCents = credit.data?.reserved_cents ?? 0;
          return {
            loyalty,
            credit: {
              balanceCents,
              reservedCents,
              availableCents: Math.max(0, balanceCents - reservedCents),
            },
          };
        });
      },
    },
  },
});
