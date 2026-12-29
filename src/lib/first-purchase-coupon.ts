import { isSingleCardId } from "./loyalty";

export const FIRST_PURCHASE_COUPON = "PRIMEIRACOMPRA10";
export const FIRST_PURCHASE_PERCENT = 10;
export const FIRST_PURCHASE_MAX_DISCOUNT_CENTS = 2000;
export const FIRST_PURCHASE_SCOPE_MESSAGE =
  "O cupom PRIMEIRACOMPRA10 é válido somente para compras de cartas e acessórios. Produtos lacrados não são válidos.";
export const FIRST_PURCHASE_USED_MESSAGE = "Cupom PRIMEIRACOMPRA10 já foi utilizado nesta conta";

export type FirstPurchaseCouponItem = {
  cardId: string;
  unitPrice: number;
  quantity: number;
};

/** Apenas cartas avulsas e acessórios entram no cupom de primeira compra. */
export function isFirstPurchaseEligibleItem(item: Pick<FirstPurchaseCouponItem, "cardId">): boolean {
  return isSingleCardId(item.cardId) || item.cardId.startsWith("accessory:");
}

/** Subtotal dos itens elegíveis, antes de excluir combos e cartas sem desconto. */
export function firstPurchaseEligibleSubtotalCents(
  items: ReadonlyArray<FirstPurchaseCouponItem>,
): number {
  return items.reduce(
    (sum, item) =>
      sum +
      (isFirstPurchaseEligibleItem(item)
        ? Math.round(item.unitPrice * 100) * item.quantity
        : 0),
    0,
  );
}

/** Remove combos e itens sem desconto da base elegível do cupom. */
export function firstPurchaseCouponBaseCents(
  items: ReadonlyArray<FirstPurchaseCouponItem>,
  bundleSubtotalCents = 0,
  noDiscountCents = 0,
): number {
  return Math.max(
    0,
    firstPurchaseEligibleSubtotalCents(items) -
      Math.max(0, bundleSubtotalCents) -
      Math.max(0, noDiscountCents),
  );
}

export function firstPurchaseDiscountCents(eligibleSubtotalCents: number): number {
  if (eligibleSubtotalCents <= 0) return 0;
  return Math.min(
    Math.round((eligibleSubtotalCents * FIRST_PURCHASE_PERCENT) / 100),
    FIRST_PURCHASE_MAX_DISCOUNT_CENTS,
  );
}
