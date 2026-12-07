// Pedido de cancelamento feito pelo cliente, usado pelo site
// (requestOrderCancellation) e pela API do app (/api/public/app/orders/cancel).
export async function requestCancellationFor(userId: string, orderId: string) {
  const { getOrderById, updateOrder } = await import("@/lib/order-cancellation.server");
  const { sendTransactionalEmailSafe } = await import("@/lib/email/send.server");
  const order = await getOrderById(
    orderId,
    "id, user_id, status, email, recipient_name, total_cents",
  );
  if (!order) throw new Response("Pedido não encontrado", { status: 404 });
  if (order.user_id !== userId) {
    throw new Response("Acesso negado", { status: 403 });
  }
  if (!["pending", "paid"].includes(order.status)) {
    throw new Response("Este pedido não pode mais ser cancelado.", { status: 400 });
  }
  await updateOrder(order.id, {
    status: "cancellation_requested",
    pre_cancel_status: order.status,
  });
  // Notifica o admin por e-mail
  await sendTransactionalEmailSafe({
    templateName: "admin-cancellation-requested",
    recipientEmail: "seviicolecionaveis@gmail.com",
    idempotencyKey: `admin-cancel-req-${order.id}`,
    templateData: {
      orderId: order.id,
      recipientName: order.recipient_name,
      customerEmail: order.email,
      totalCents: order.total_cents,
      preCancelStatus: order.status,
    },
  });
  return { ok: true };
}
