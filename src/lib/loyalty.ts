// Loyalty / Programa de Pontos Sevii — constantes e helpers puros (isomórficos).

export const REAIS_PER_POINT = 5;           // R$ 5 gastos = 1 ponto (base Bronze) — 100 pts = R$5 → 1% de retorno
export const POINTS_PER_REAL = 1 / REAIS_PER_POINT;
export const POINTS_PER_REDEEM_BLOCK = 100; // múltiplos de 100 pontos
export const CENTS_PER_REDEEM_BLOCK = 500;  // 100 pontos = R$ 5,00
export const MIN_REDEEM_POINTS = 100;
export const SIGNUP_BONUS_POINTS = 50;
export const BIRTHDAY_BONUS_POINTS = 100;
export const EXPIRATION_MONTHS = 12;        // pontos expiram após 12 meses

// ---------------- Tiers ----------------
export type LoyaltyTier = "bronze" | "silver" | "gold";

export interface TierConfig {
  key: LoyaltyTier;
  label: string;
  /** Pontos ganhos ao longo da vida para entrar nesse tier. */
  threshold: number;
  /** Multiplicador em basis points (10000 = 1.00x). */
  multiplierBp: number;
  color: string; // tailwind class fragment
}

export const TIERS: TierConfig[] = [
  { key: "bronze", label: "Bronze", threshold: 0,    multiplierBp: 10000, color: "amber-700" },
  { key: "silver", label: "Prata",  threshold: 500,  multiplierBp: 12500, color: "slate-400" },
  { key: "gold",   label: "Ouro",   threshold: 2000, multiplierBp: 15000, color: "yellow-500" },
];

// ---------------- Regras configuráveis ----------------
// As regras ficam na tabela public.loyalty_settings (editadas pelo painel do
// site ou pelo hub de fidelidade do app). As constantes acima são os valores
// iniciais e o padrão quando a tabela não responde.
export interface LoyaltyRules {
  reaisPerPoint: number;
  pointsPerRedeemBlock: number;
  centsPerRedeemBlock: number;
  minRedeemPoints: number;
  signupBonusPoints: number;
  birthdayBonusPoints: number;
  expirationMonths: number;
  silverThreshold: number;
  goldThreshold: number;
  silverMultiplierBp: number;
  goldMultiplierBp: number;
}

export const DEFAULT_LOYALTY_RULES: LoyaltyRules = {
  reaisPerPoint: REAIS_PER_POINT,
  pointsPerRedeemBlock: POINTS_PER_REDEEM_BLOCK,
  centsPerRedeemBlock: CENTS_PER_REDEEM_BLOCK,
  minRedeemPoints: MIN_REDEEM_POINTS,
  signupBonusPoints: SIGNUP_BONUS_POINTS,
  birthdayBonusPoints: BIRTHDAY_BONUS_POINTS,
  expirationMonths: EXPIRATION_MONTHS,
  silverThreshold: 500,
  goldThreshold: 2000,
  silverMultiplierBp: 12500,
  goldMultiplierBp: 15000,
};

/** Converte a linha de public.loyalty_settings em LoyaltyRules (com padrão para campos ausentes). */
export function rulesFromRow(row: Record<string, unknown> | null | undefined): LoyaltyRules {
  const n = (v: unknown, d: number) => (typeof v === "number" && Number.isFinite(v) && v > 0 ? v : d);
  const D = DEFAULT_LOYALTY_RULES;
  if (!row) return D;
  return {
    reaisPerPoint: n(row.reais_per_point, D.reaisPerPoint),
    pointsPerRedeemBlock: n(row.points_per_redeem_block, D.pointsPerRedeemBlock),
    centsPerRedeemBlock: n(row.cents_per_redeem_block, D.centsPerRedeemBlock),
    minRedeemPoints: n(row.min_redeem_points, D.minRedeemPoints),
    signupBonusPoints: typeof row.signup_bonus_points === "number" ? row.signup_bonus_points : D.signupBonusPoints,
    birthdayBonusPoints: typeof row.birthday_bonus_points === "number" ? row.birthday_bonus_points : D.birthdayBonusPoints,
    expirationMonths: n(row.expiration_months, D.expirationMonths),
    silverThreshold: n(row.silver_threshold, D.silverThreshold),
    goldThreshold: n(row.gold_threshold, D.goldThreshold),
    silverMultiplierBp: n(row.silver_multiplier_bp, D.silverMultiplierBp),
    goldMultiplierBp: n(row.gold_multiplier_bp, D.goldMultiplierBp),
  };
}

/** Níveis com os limites e multiplicadores das regras atuais. */
export function tiersFor(rules: LoyaltyRules = DEFAULT_LOYALTY_RULES): TierConfig[] {
  return [
    { ...TIERS[0] },
    { ...TIERS[1], threshold: rules.silverThreshold, multiplierBp: rules.silverMultiplierBp },
    { ...TIERS[2], threshold: rules.goldThreshold, multiplierBp: rules.goldMultiplierBp },
  ];
}

export function tierFromLifetime(lifetimeEarned: number, rules: LoyaltyRules = DEFAULT_LOYALTY_RULES): TierConfig {
  const tiers = tiersFor(rules);
  let current = tiers[0];
  for (const t of tiers) if (lifetimeEarned >= t.threshold) current = t;
  return current;
}

export function nextTier(currentKey: LoyaltyTier, rules: LoyaltyRules = DEFAULT_LOYALTY_RULES): TierConfig | null {
  const tiers = tiersFor(rules);
  const idx = tiers.findIndex((t) => t.key === currentKey);
  return idx >= 0 && idx < tiers.length - 1 ? tiers[idx + 1] : null;
}

export function multiplierLabel(bp: number): string {
  const v = bp / 10000;
  return v.toLocaleString("pt-BR", { minimumFractionDigits: v % 1 === 0 ? 0 : 2, maximumFractionDigits: 2 }) + "x";
}

/**
 * Pontos ganhos em um pedido pago (base = subtotal − descontos, em centavos),
 * aplicando o multiplicador de tier (em basis points; 10000 = 1.00x).
 */
export function pointsEarnedFromCents(
  baseAfterDiscountCents: number,
  multiplierBp: number = 10000,
  rules: LoyaltyRules = DEFAULT_LOYALTY_RULES,
): number {
  if (!baseAfterDiscountCents || baseAfterDiscountCents <= 0) return 0;
  // R$ 5 = 1 pt → centavos/500 = pts (base). Multiplicador via bp.
  const base = baseAfterDiscountCents / (100 * rules.reaisPerPoint);
  return Math.floor((base * multiplierBp) / 10000);
}


/** Converte pontos resgatados em desconto (centavos). */
export function pointsToDiscountCents(points: number, rules: LoyaltyRules = DEFAULT_LOYALTY_RULES): number {
  if (!points || points <= 0) return 0;
  const blocks = Math.floor(points / rules.pointsPerRedeemBlock);
  return blocks * rules.centsPerRedeemBlock;
}

/** Normaliza pontos para múltiplos válidos, respeitando saldo e teto. */
export function normalizeRedeemPoints(
  desired: number,
  balance: number,
  maxDiscountableCents: number,
  rules: LoyaltyRules = DEFAULT_LOYALTY_RULES,
): number {
  if (!desired || desired < rules.minRedeemPoints) return 0;
  const maxByCents = Math.floor(maxDiscountableCents / rules.centsPerRedeemBlock) * rules.pointsPerRedeemBlock;
  const cap = Math.min(balance, maxByCents);
  if (cap < rules.minRedeemPoints) return 0;
  const blocks = Math.floor(Math.min(desired, cap) / rules.pointsPerRedeemBlock);
  return blocks * rules.pointsPerRedeemBlock;
}

// ---------------- Resgate restrito a cartas avulsas ----------------
// Itens não-carta usam um prefixo no id ("sealed:", "accessory:", "videogame:",
// "panel:", "stack:", etc). Cartas avulsas usam o uuid da tabela `cards` OU o id
// composto do catálogo (`nome__colecao__numero`), que nunca contém ":".
const NON_SINGLE_PREFIX_RE = /^[a-z_]+:/i;

/**
 * Cartas avulsas acumulam e aceitam resgate de pontos.
 * Produtos lacrados, acessórios, videogames, painéis e pilhas acumulam pontos,
 * mas não podem ser pagos com pontos.
 */
export function isSingleCardId(cardId: string | null | undefined): boolean {
  return typeof cardId === "string" && cardId.length > 0 && !NON_SINGLE_PREFIX_RE.test(cardId);
}


/** Subtotal (em centavos) apenas das cartas avulsas do carrinho. unitPrice em reais. */
export function singlesSubtotalCents(
  items: ReadonlyArray<{ cardId: string; unitPrice: number; quantity: number }>,
): number {
  return items.reduce(
    (sum, i) => sum + (isSingleCardId(i.cardId) ? Math.round(i.unitPrice * 100) * i.quantity : 0),
    0,
  );
}

export function formatPoints(n: number): string {
  return n.toLocaleString("pt-BR");
}

export type LoyaltyReason =
  | "signup"
  | "birthday"
  | "order_earned"
  | "order_redeemed"
  | "admin_adjust"
  | "refund"
  | "expiration";

export const REASON_LABEL: Record<LoyaltyReason, string> = {
  signup: "Bônus de boas-vindas",
  birthday: "Bônus de aniversário",
  order_earned: "Pontos do pedido",
  order_redeemed: "Resgate em pedido",
  admin_adjust: "Ajuste manual",
  refund: "Estorno",
  expiration: "Pontos expirados",
};
