import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ usedAccounts: new Set<string>() }));

vi.mock("@/integrations/supabase/client.server", () => ({
  supabaseAdmin: {
    from: (table: string) => {
      if (table !== "orders") throw new Error(`Tabela inesperada: ${table}`);
      let userId = "";
      type Query = {
        eq: (field: string, value: string) => Query;
        neq: () => Promise<{ count: number; error: null }>;
      };
      const query: Query = {
        eq: (field, value) => {
          if (field === "user_id") userId = value;
          return query;
        },
        neq: async () => ({ count: mocks.usedAccounts.has(userId) ? 1 : 0, error: null }),
      };
      return { select: () => query };
    },
  },
}));
vi.mock("@/lib/mercadopago.server", () => ({
  createPixPayment: vi.fn(),
  getPixPayment: vi.fn(),
  createCardPaymentMP: vi.fn(),
}));
vi.mock("@/lib/stripe.server", () => ({ createStripeClient: vi.fn() }));
vi.mock("@/lib/orders.server", () => ({ markOrderPaid: vi.fn(), cancelOrder: vi.fn() }));
vi.mock("@/lib/customer-finance.server", () => ({
  reserveStoreCredit: vi.fn(),
  attachCreditProvider: vi.fn(),
  prepareExistingCreditPayment: vi.fn(),
}));
vi.mock("@/lib/email/send.server", () => ({ sendTransactionalEmailSafe: vi.fn() }));
vi.mock("@/lib/event-mode.server", () => ({ assertSalesOpen: vi.fn() }));

import { previewCouponServer } from "./payments.server";

describe("PRIMEIRACOMPRA10 por conta", () => {
  beforeEach(() => mocks.usedAccounts.clear());

  it("permite a primeira compra e calcula 10% somente sobre a base elegível", async () => {
    const result = await previewCouponServer("conta-a", "primeiracompra10", 30000, 10000);
    expect(result).toMatchObject({
      valid: true,
      code: "PRIMEIRACOMPRA10",
      discountCents: 1000,
    });
  });

  it("bloqueia uma segunda compra com o cupom na mesma conta", async () => {
    mocks.usedAccounts.add("conta-a");
    const result = await previewCouponServer("conta-a", "PRIMEIRACOMPRA10", 10000, 10000);
    expect(result).toEqual({
      valid: false,
      error: "Cupom PRIMEIRACOMPRA10 já foi utilizado nesta conta",
    });
  });

  it("não bloqueia outra conta pelo uso de uma conta diferente", async () => {
    mocks.usedAccounts.add("conta-a");
    const result = await previewCouponServer("conta-b", "PRIMEIRACOMPRA10", 10000, 10000);
    expect(result).toMatchObject({ valid: true, discountCents: 1000 });
  });

  it("recusa o cupom quando não há cartas nem acessórios elegíveis", async () => {
    const result = await previewCouponServer("conta-a", "PRIMEIRACOMPRA10", 20000, 0);
    expect(result).toEqual({
      valid: false,
      error: "O cupom PRIMEIRACOMPRA10 é válido somente para compras de cartas e acessórios. Produtos lacrados não são válidos.",
    });
  });
});
