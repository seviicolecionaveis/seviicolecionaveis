import { settleStoreCredit, releaseStoreCreditIfTerminal } from '@/lib/customer-finance.server';
import { PAID_ORDER_STATUSES } from "@/lib/order-status";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { sendTransactionalEmailSafe } from "@/lib/email/send.server";
import { sendScheduleConfirmations } from "@/lib/schedule-confirmation.server";
import { processPaidCheckoutFulfillment } from "@/lib/checkout-fulfillment.server";

/**
 * Debita o saldo de vale-presente carteira reservado em wallet_deduction_cents.
 * Idempotente: zera o campo após debitar para evitar débito duplo se chamado de novo.
 */
async function applyWalletDeductionForOrder(orderId: string) {
  const { data: order } = await supabaseAdmin
    .from("orders")
    .select("id, user_id, coupon_code, wallet_deduction_cents")
    .eq("id", orderId)
    .maybeSingle();
  if (!order || !order.coupon_code) return;
  const amount = order.wallet_deduction_cents ?? 0;
  if (amount <= 0) return;

  // Marca como debitado antes de tentar — evita débito duplo se markOrderPaid
  // for chamado novamente (webhook + retorno do front, por exemplo).
  const { data: claimed } = await supabaseAdmin
    .from("orders")
    .update({ wallet_deduction_cents: 0 })
    .eq("id", orderId)
    .eq("wallet_deduction_cents", amount)
    .select("id")
    .maybeSingle();
  if (!claimed) return;

  for (let attempt = 0; attempt < 5; attempt++) {
    const { data: c } = await supabaseAdmin
      .from("coupons")
      .select("id, balance_cents, used_count, user_id")
      .eq("code", order.coupon_code)
      .maybeSingle();
    if (!c || c.balance_cents == null) return;
    if (c.user_id && c.user_id !== order.user_id) return;
    const newBalance = Math.max(0, c.balance_cents - amount);
    const { data: upd } = await supabaseAdmin
      .from("coupons")
      .update({ balance_cents: newBalance, used_count: c.used_count + 1 })
      .eq("id", c.id)
      .eq("balance_cents", c.balance_cents)
      .select("id")
      .maybeSingle();
    if (upd) return;
  }
}

/**
 * Credita e debita pontos do programa de fidelidade quando um pedido é pago.
 * - Crédito: 1 ponto a cada R$ 5,00 sobre o subtotal após descontos
 *   (frete NÃO acumula pontos; valor pago com créditos/vale-presente também não)
 * - Débito: pontos resgatados no checkout (lançados como entrada negativa)
 * Idempotente via índice único (order_id, reason).
 */
async function applyLoyaltyForOrder(orderId: string) {
  const { data: order } = await supabaseAdmin
    .from("orders")
    .select(
      "id, user_id, subtotal_cents, discount_cents, coupon_discount_cents, pix_discount_cents, bundle_discount_cents, wallet_deduction_cents, points_redeemed, points_discount_cents, points_earned",
    )
    .eq("id", orderId)
    .maybeSingle();
  if (!order || !order.user_id) return;

  const { pointsEarnedFromCents } = await import("@/lib/loyalty");

  // Base = apenas produtos (frete fica de fora, pois subtotal_cents não o inclui),
  // menos todos os descontos e menos o valor coberto por créditos de vale-presente.
  const discountSum =
    (order.coupon_discount_cents ?? 0) +
    (order.pix_discount_cents ?? 0) +
    (order.bundle_discount_cents ?? 0) +
    (order.points_discount_cents ?? 0);
  const discountTotal = Math.max(order.discount_cents ?? 0, discountSum);
  const wallet = order.wallet_deduction_cents ?? 0;
  const base = Math.max(0, (order.subtotal_cents ?? 0) - discountTotal - wallet);

  // Multiplicador por tier do usuário (10000 = 1.00x).
  let multiplierBp = 10000;
  const { data: mp } = await supabaseAdmin.rpc("user_tier_multiplier_bp", { _user_id: order.user_id });
  if (typeof mp === "number" && mp > 0) multiplierBp = mp;

  const { getLoyaltyRules } = await import("@/lib/loyalty-rules.server");
  const earned = pointsEarnedFromCents(base, multiplierBp, await getLoyaltyRules());


  if (earned > 0 && (order.points_earned ?? 0) === 0) {
    const { error } = await supabaseAdmin.from("loyalty_points_ledger").insert({
      user_id: order.user_id,
      delta: earned,
      reason: "order_earned",
      order_id: order.id,
      description: `Pontos do pedido #${order.id.slice(0, 8)}`,
      metadata: { multiplier_bp: multiplierBp },
    });
    if (!error) {
      await supabaseAdmin.from("orders").update({ points_earned: earned }).eq("id", order.id);
    }
  }


  const redeemed = order.points_redeemed ?? 0;
  if (redeemed > 0) {
    await supabaseAdmin.from("loyalty_points_ledger").insert({
      user_id: order.user_id,
      delta: -redeemed,
      reason: "order_redeemed",
      order_id: order.id,
      description: `Resgate no pedido #${order.id.slice(0, 8)}`,
    });
    // duplicado é silenciosamente bloqueado pelo índice único
  }
}

/**
 * Pedido pago cujo item esgotou antes da baixa: o pedido é mantido e a pendência
 * vai para o sino do admin, que resolve pelo cancelamento do item (saldo ou estorno).
 */
async function recordPaidStockShortage(
  orderId: string,
  shortages: { name: string; wanted: number; available: number | null }[],
) {
  try {
    const { data: order } = await supabaseAdmin
      .from("orders").select("recipient_name, email").eq("id", orderId).maybeSingle();
    const summary = shortages.map((s) => `${s.wanted}× ${s.name} (${s.available == null ? "estoque a conferir" : `havia ${s.available}`})`).join(", ");
    const { error } = await supabaseAdmin.from("admin_notifications").upsert({
      kind: "stock_shortage", action: "review", source: "system",
      title: `Pedido pago sem estoque: ${summary}`.slice(0, 300),
      target_type: "order", target_id: orderId, target_code: `#${orderId.slice(0, 8).toUpperCase()}`,
      customer_name: order?.recipient_name ?? null, customer_email: order?.email ?? null,
      details: { shortages }, dedupe_key: `stock-shortage|${orderId}`,
    }, { onConflict: "dedupe_key", ignoreDuplicates: true });
    if (error) console.error("[stock-shortage] notification", error.message);
    if (order?.email) await sendTransactionalEmailSafe({
      templateName: "stock-shortage", recipientEmail: order.email,
      idempotencyKey: `paid-stock-shortage-${orderId}`,
      templateData: { orderId, shortages },
    });
  } catch (e) {
    console.error("[stock-shortage] notification", e);
  }
}

/** Baixa o estoque dos itens do pedido uma única vez (trava em stock_decremented). */
export async function decrementOrderStock(orderId: string) {
  // Trava atômica: só um processamento consegue marcar stock_decremented de
  // false -> true. Webhooks repetidos/concorrentes do Mercado Pago não baixam
  // o estoque mais de uma vez.
  const { data: claimed, error: claimError } = await supabaseAdmin.rpc('accessory_claim_order_stock', { p_order: orderId });
  if (claimError) {
    // Keep the payment/order recoverable and record the shortage before retrying the paid pipeline.
    const { data: pendingAccessories } = await supabaseAdmin.from("order_items")
      .select("card_name, quantity").eq("order_id", orderId).like("card_id", "accessory:%");
    if (/Estoque insuficiente|Acessório não encontrado/.test(claimError.message) && pendingAccessories?.length) await recordPaidStockShortage(orderId,
      pendingAccessories.map((it) => ({ name: it.card_name ?? "Acessório", wanted: it.quantity, available: null })));
    throw new Error('Não foi possível confirmar o estoque de acessórios.');
  }
  const shouldDecrement = claimed === true;
  if (!shouldDecrement) {
    console.warn("[markOrderPaid] estoque já decrementado, pulando baixa", orderId);
  }

  const { data: items } = await supabaseAdmin
    .from("order_items")
    .select("card_id, quantity, finish, card_name, collection, card_number")
    .eq("order_id", orderId);

  if (items && shouldDecrement) {
    const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    const shortages: { name: string; wanted: number; available: number }[] = [];
    const noteShortage = (name: string | null, wanted: number, available: number) => {
      if (available < wanted) shortages.push({ name: name ?? "Item", wanted, available: Math.max(0, available) });
    };
    for (const it of items) {

      // Panel (virtual product with its own stock in the panels table)
      if (typeof it.card_id === "string" && it.card_id.startsWith("panel:")) {
        const panelId = it.card_id.slice("panel:".length);
        if (UUID_RE.test(panelId)) {
          const { data: panel } = await supabaseAdmin
            .from("panels")
            .select("stock")
            .eq("id", panelId)
            .maybeSingle();
          if (!panel) noteShortage(it.card_name, it.quantity, 0);
          if (panel) {
            noteShortage(it.card_name, it.quantity, panel.stock ?? 0);
            const newStock = Math.max(0, (panel.stock ?? 0) - it.quantity);
            await supabaseAdmin.from("panels").update({ stock: newStock }).eq("id", panelId);
          }
        }
        continue;
      }
      // Sealed product (own stock in the sealed_products table)
      if (typeof it.card_id === "string" && it.card_id.startsWith("sealed:")) {
        const sealedId = it.card_id.slice("sealed:".length);
        if (UUID_RE.test(sealedId)) {
          const { data: sealed } = await supabaseAdmin
            .from("sealed_products")
            .select("stock")
            .eq("id", sealedId)
            .maybeSingle();
          if (!sealed) noteShortage(it.card_name, it.quantity, 0);
          if (sealed) {
            noteShortage(it.card_name, it.quantity, sealed.stock ?? 0);
            const newStock = Math.max(0, (sealed.stock ?? 0) - it.quantity);
            await supabaseAdmin.from("sealed_products").update({ stock: newStock }).eq("id", sealedId);
          }
        }
        continue;
      }
      // Accessories are processed transactionally below, once per order.
      if (typeof it.card_id === "string" && it.card_id.startsWith("accessory:")) continue;
      // Videogame (own stock in the videogames table)
      if (typeof it.card_id === "string" && it.card_id.startsWith("videogame:")) {
        const videogameId = it.card_id.slice("videogame:".length);
        if (UUID_RE.test(videogameId)) {
          const { data: videogame } = await supabaseAdmin
            .from("videogames")
            .select("stock")
            .eq("id", videogameId)
            .maybeSingle();
          if (!videogame) noteShortage(it.card_name, it.quantity, 0);
          if (videogame) {
            noteShortage(it.card_name, it.quantity, videogame.stock ?? 0);
            const newStock = Math.max(0, (videogame.stock ?? 0) - it.quantity);
            await supabaseAdmin.from("videogames").update({ stock: newStock }).eq("id", videogameId);
          }
        }
        continue;
      }
      // Magnet (Ímã) is a virtual finish — decrement from the underlying base
      // Foil/Normal cards (Foil first, then Normal) matching name/collection/number.
      if (it.finish === "Ímã") {
        let remaining = it.quantity;
        const { data: bases } = await supabaseAdmin
          .from("cards")
          .select("id, stock, finish")
          .eq("name", it.card_name)
          .eq("collection", it.collection ?? "")
          .eq("card_number", it.card_number ?? "")
          .in("finish", ["Foil", "Normal"]);
        const ordered = (bases ?? []).sort((a, b) => {
          if (a.finish === b.finish) return (b.stock ?? 0) - (a.stock ?? 0);
          return a.finish === "Foil" ? -1 : 1;
        });
        for (const b of ordered) {
          if (remaining <= 0) break;
          const take = Math.min(remaining, b.stock ?? 0);
          if (take <= 0) continue;
          await supabaseAdmin
            .from("cards")
            .update({ stock: (b.stock ?? 0) - take })
            .eq("id", b.id);
          remaining -= take;
        }
        if (remaining > 0) noteShortage(`${it.card_name} (Ímã)`, it.quantity, it.quantity - remaining);
        continue;
      }
      if (!it.card_id || !UUID_RE.test(it.card_id)) continue; // other virtual product
      const { data: card } = await supabaseAdmin
        .from("cards")
        .select("stock")
        .eq("id", it.card_id)
        .maybeSingle();
      if (!card) noteShortage(it.card_name, it.quantity, 0);
      if (card) {
        noteShortage(it.card_name, it.quantity, card.stock ?? 0);
        const newStock = Math.max(0, (card.stock ?? 0) - it.quantity);
        await supabaseAdmin.from("cards").update({ stock: newStock }).eq("id", it.card_id);
      }
    }
    if (shortages.length > 0) await recordPaidStockShortage(orderId, shortages);
  }

}

export async function markOrderPaid(
  orderId: string,
  paymentRef?: { stripePaymentIntent?: string; mercadopagoPaymentId?: string },
  opts?: { notifyCustomer?: boolean; skipShippingLabel?: boolean },
) {
  const notifyCustomer = opts?.notifyCustomer !== false;
  const { data: order } = await supabaseAdmin
    .from("orders")
    .select("id, status")
    .eq("id", orderId)
    .maybeSingle();
  if (!order) return;
  // Pedidos que já passaram do pagamento (em preparo, enviado, entregue…) já
  // tiveram o estoque baixado — nunca baixar de novo.
  const POST_PAID = PAID_ORDER_STATUSES;
  if (POST_PAID.includes(order.status)) {
    await processPaidCheckoutFulfillment(orderId, notifyCustomer);
    return;
  }

  await settleStoreCredit(orderId, paymentRef);
  await decrementOrderStock(orderId);

  await supabaseAdmin.from("stock_reservations").delete().eq("order_id", orderId);
  await supabaseAdmin.from("accessory_stock_reservations").delete().eq("order_id", orderId);
  await supabaseAdmin.from("product_stock_reservations").delete().eq("order_id", orderId);

  const { error: paidError } = await supabaseAdmin
    .from("orders")
    .update({
      status: "paid",
      stock_decremented: true,
      updated_at: new Date().toISOString(),
      ...(paymentRef?.stripePaymentIntent
        ? { stripe_payment_intent: paymentRef.stripePaymentIntent }
        : {}),
      ...(paymentRef?.mercadopagoPaymentId
        ? { mercadopago_payment_id: paymentRef.mercadopagoPaymentId }
        : {}),
    })
    .eq("id", orderId);
  if (paidError) throw new Error(paidError.message);
  const checkoutFulfillmentHandled = await processPaidCheckoutFulfillment(orderId, notifyCustomer);

  // Programa de Pontos: credita pontos ganhos e debita pontos resgatados.
  // Roda ANTES do débito de carteira porque precisa ler wallet_deduction_cents
  // (compras pagas totalmente com créditos não acumulam pontos).
  try {
    await applyLoyaltyForOrder(orderId);
  } catch (e) {
    console.error("[markOrderPaid] applyLoyaltyForOrder falhou:", e);
  }

  // Débito de vale-presente carteira (só agora, quando o pagamento confirma).
  try {
    await applyWalletDeductionForOrder(orderId);
  } catch (e) {
    console.error("[markOrderPaid] applyWalletDeductionForOrder falhou:", e);
  }




  // Lookup do pedido (necessário para decidir Superfrete x Pilha)
  const { data: full } = await supabaseAdmin
    .from("orders")
    .select("id, email, recipient_name, total_cents, user_id, shipping_method, shipping_cost_cents, arte_em_cards_code, scheduled_at, schedule_kind, street, number, complement, neighborhood, city, state, notes, hand_delivery_fee_status, event_id, fulfillment_group_id, fulfillment_operation_key")
    .eq("id", orderId)
    .maybeSingle();

  if (full?.shipping_method === "card_stack" || full?.shipping_method === "arrange") {
    // Pilha de Cartas (ou entrega "a combinar"): não compra etiqueta;
    // armazena os itens na pilha do cliente para combinar depois.
    try {
      const { addOrderToStack } = await import("@/lib/card-stack.server");
      await addOrderToStack(orderId);
      // Se entrou via "arrange", padroniza o método para card_stack para
      // refletir o destino real do pedido nas listagens.
      if (full.shipping_method === "arrange") {
        await supabaseAdmin
          .from("orders")
          .update({ shipping_method: "card_stack", updated_at: new Date().toISOString() })
          .eq("id", orderId);
      }
    } catch (e) {
      console.error("[markOrderPaid] addOrderToStack falhou:", e);
    }
  } else if (!opts?.skipShippingLabel) {
    // Compra etiqueta Superfrete automaticamente (best-effort)
    try {
      const { purchaseShippingLabel } = await import("@/lib/superfrete-label.server");
      await purchaseShippingLabel(orderId);
    } catch (e) {
      console.error("[markOrderPaid] purchaseShippingLabel falhou:", e);
    }
  }

  // Garante código Arte em Cards quando o pedido pagou a taxa semanal
  // e ainda não usou um código existente.
  if (
    full?.shipping_method === "arte_em_cards" &&
    full.user_id &&
    !full.arte_em_cards_code &&
    (full.shipping_cost_cents ?? 0) > 0
  ) {
    try {
      const { ensureCodeForUser } = await import("@/lib/arte-em-cards.server");
      const issued = await ensureCodeForUser(full.user_id);
      await supabaseAdmin
        .from("orders")
        .update({ arte_em_cards_code: issued.code })
        .eq("id", orderId);
      if (full.email) {
        await sendTransactionalEmailSafe({
          templateName: "arte-em-cards-code",
          recipientEmail: full.email,
          idempotencyKey: `arte-em-cards-code-${full.user_id}-${issued.cycleStart.toISOString()}`,
          templateData: {
            recipientName: full.recipient_name?.split(/\s+/)[0],
            code: issued.code,
            cycleEnd: issued.cycleEnd.toISOString(),
          },
        });
      }
    } catch (e) {
      console.error("[markOrderPaid] ensureCodeForUser falhou:", e);
    }
  }

  if (full?.scheduled_at && !checkoutFulfillmentHandled) {
    try { await sendScheduleConfirmations(full, "", { skipClient: !notifyCustomer }); }
    catch (error) { console.error("[markOrderPaid] schedule confirmation failed", error); }
  }

  if (full?.email) {
    if (!full.scheduled_at && notifyCustomer) await sendTransactionalEmailSafe({
      templateName: "payment-confirmed",
      recipientEmail: full.email,
      idempotencyKey: `payment-confirmed-${full.id}`,
      templateData: {
        recipientName: full.recipient_name?.split(/\s+/)[0],
        orderId: full.id,
        totalCents: full.total_cents,
      },
    });

    // Brevo: best-effort upsert do cliente na lista "Clientes" (não bloqueia o fluxo).
    try {
      if (process.env.BREVO_API_KEY) {
        const { upsertContact, ensureCustomersListId, ensureNewsletterListId } =
          await import("./brevo.server");
        const [customersListId, newsletterListId] = await Promise.all([
          ensureCustomersListId(),
          ensureNewsletterListId(),
        ]);
        const firstName = full.recipient_name?.split(/\s+/)[0] ?? null;
        const lastName =
          full.recipient_name?.split(/\s+/).slice(1).join(" ") || null;
        await upsertContact({
          email: full.email,
          firstName,
          lastName,
          listIds: [customersListId, newsletterListId],
          attributes: { SOURCE: "purchase", LAST_ORDER_AT: new Date().toISOString() },
        });
      }
    } catch (e) {
      console.error("[markOrderPaid] brevo upsertContact falhou:", e);
    }
  }
}

// Automatic cancellation (expired/rejected payment, cron, duplicate cleanup).
// Auction orders are never auto-cancelled: the customer can generate a new Pix
// from the same order; only an admin cancels them manually.
export async function cancelOrder(orderId: string) {
  const { data: o } = await supabaseAdmin.from("orders").select("origin").eq("id", orderId).maybeSingle();
  if (!(await releaseStoreCreditIfTerminal(orderId))) return;
  if (o?.origin === "auction") return;
  if (o?.origin === "quote") {
    const { data: quote, error: quoteError } = await supabaseAdmin.from("quotes").select("status,expires_at").eq("order_id",orderId).maybeSingle();
    if (quoteError) throw new Error("Não foi possível verificar a validade da encomenda.");
    const { keepQuoteOrderOpen } = await import("./quote-order-rules");
    if (keepQuoteOrderOpen(o.origin,quote)) return;
  }
  await supabaseAdmin.from("stock_reservations").delete().eq("order_id", orderId);
  await supabaseAdmin.from("accessory_stock_reservations").delete().eq("order_id", orderId);
  await supabaseAdmin.from("product_stock_reservations").delete().eq("order_id", orderId);
  await supabaseAdmin
    .from("orders")
    .update({ status: "cancelled", updated_at: new Date().toISOString() })
    .eq("id", orderId)
    .eq("status", "pending");
}
