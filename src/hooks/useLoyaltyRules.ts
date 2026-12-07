import { useQuery } from "@tanstack/react-query";
import { DEFAULT_LOYALTY_RULES, type LoyaltyRules } from "@/lib/loyalty";
import { getLoyaltyRulesPublic } from "@/lib/loyalty.functions";

/** Regras de fidelidade em vigor (tabela loyalty_settings), com os valores padrão enquanto carrega. */
export function useLoyaltyRules(): LoyaltyRules {
  const { data } = useQuery({
    queryKey: ["loyalty-rules"],
    queryFn: () => getLoyaltyRulesPublic(),
    staleTime: 5 * 60_000,
  });
  return data ?? DEFAULT_LOYALTY_RULES;
}
