import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { DEFAULT_LOYALTY_RULES, rulesFromRow, type LoyaltyRules } from "@/lib/loyalty";

// Regras de fidelidade em vigor (tabela public.loyalty_settings). Cache curto
// para não consultar o banco a cada pedido; se a tabela ainda não existir ou
// falhar, usa os valores padrão (os mesmos de antes).
let cache: { at: number; rules: LoyaltyRules } | null = null;
const TTL_MS = 60_000;

export async function getLoyaltyRules(): Promise<LoyaltyRules> {
  if (cache && Date.now() - cache.at < TTL_MS) return cache.rules;
  try {
    // A tabela é nova e ainda não está nos tipos gerados.
    const { data, error } = await (
      supabaseAdmin as unknown as {
        from: (t: string) => {
          select: (c: string) => {
            eq: (
              k: string,
              v: boolean,
            ) => {
              maybeSingle: () => Promise<{ data: Record<string, unknown> | null; error: unknown }>;
            };
          };
        };
      }
    )
      .from("loyalty_settings")
      .select("*")
      .eq("id", true)
      .maybeSingle();
    if (error) throw error;
    const rules = rulesFromRow(data);
    cache = { at: Date.now(), rules };
    return rules;
  } catch (e) {
    console.error("[loyalty] regras padrão (falha ao ler loyalty_settings)", e);
    return DEFAULT_LOYALTY_RULES;
  }
}
