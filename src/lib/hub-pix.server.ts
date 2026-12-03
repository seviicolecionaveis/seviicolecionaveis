import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

export type HubPixView = { paymentId: string; status: string; amountCents: number; qrCode: string | null; qrCodeBase64: string | null; expiresAt: string | null };

const MAX_PIX_MINUTES = 60 * 24 * 29;

function view(p: any): HubPixView {
  return { paymentId: p.id, status: p.status, amountCents: p.amount_cents, qrCode: p.pix_qr_code ?? null, qrCodeBase64: p.pix_qr_code_base64 ?? null, expiresAt: p.expires_at ?? null };
}

/** Prepares (caller JWT: owner/admin rechecked in the DB) and creates the group's delivery-fee Pix once. */
export async function openGroupPix(caller: SupabaseClient<Database>, userId: string, groupId: string): Promise<HubPixView> {
  const { data: prepared, error } = await (caller as any).rpc("hub_prepare_group_pix", { p_group: groupId });
  if (error) throw new Error(error.message);
  const payment: any = prepared;
  if (payment.status === "paid" || payment.pix_qr_code) return view(payment);

  const db = supabaseAdmin as any;
  const ownerId = payment.schedule_snapshot?.user_id ?? userId;
  const [{ data: profile }, { data: authUser }] = await Promise.all([
    db.from("profiles").select("cpf, full_name").eq("user_id", ownerId).maybeSingle(),
    supabaseAdmin.auth.admin.getUserById(ownerId),
  ]);
  if (!profile?.cpf) throw new Error("Complete ou corrija o CPF em Minha conta antes de gerar o Pix.");
  const email = authUser?.user?.email;
  if (!email) throw new Error("Conta sem e-mail para gerar o Pix.");
  const minutes = Math.min(MAX_PIX_MINUTES, Math.floor((new Date(payment.expires_at).getTime() - Date.now()) / 60000) - 1);
  if (minutes < 30) throw new Error("Prazo de pagamento encerrado para este agendamento.");
  const [firstName, ...rest] = String(profile.full_name ?? "Cliente").trim().split(/\s+/);
  const baseUrl = process.env.PUBLIC_SITE_URL ?? "https://seviicolecionaveis.com.br";
  const { createPixPayment } = await import("./mercadopago.server");
  const pix = await createPixPayment({
    amountCents: payment.amount_cents,
    description: "Taxa de Entrega em mãos — Sevii",
    payerEmail: email,
    payerFirstName: firstName,
    payerLastName: rest.join(" ") || "Sevii",
    payerCpf: profile.cpf,
    externalReference: payment.reference,
    notificationUrl: `${baseUrl}/api/public/payments/mercadopago-webhook`,
    expiresInMinutes: minutes,
    operationKey: payment.reference,
  });
  const { data: saved, error: saveError } = await db.rpc("hub_save_group_pix", {
    p_payment: payment.id, p_provider_id: String(pix.id), p_reference: payment.reference, p_amount: payment.amount_cents / 100,
    p_currency: "BRL", p_method: "pix", p_code: pix.qr_code, p_image: pix.qr_code_base64, p_expires: new Date(pix.date_of_expiration).toISOString(),
  });
  if (saveError) throw new Error("Não foi possível registrar o Pix. Tente novamente.");
  return view(saved);
}

/** Confirms a hub fee payment from the provider's verified state (service role only). */
export async function confirmGroupPixByReference(reference: string, providerId: string) {
  const { getPixPayment } = await import("./mercadopago.server");
  const remote = await getPixPayment(providerId);
  if (remote.external_reference !== reference) throw new Error("Referência divergente");
  const db = supabaseAdmin as any;
  const { data: payment } = await db.from("hub_fee_payments").select("id").eq("reference", reference).maybeSingle();
  if (!payment) return { confirmed: false };
  const { data, error } = await db.rpc("hub_confirm_group_pix", {
    p_payment: payment.id, p_provider_id: String(providerId), p_reference: reference, p_amount: (remote.amount_cents ?? 0) / 100,
    p_currency: remote.currency_id ?? null, p_method: remote.payment_method_id ?? null, p_status: remote.status, p_approved_at: remote.date_approved ?? null,
  });
  if (error) throw new Error(error.message);
  return data;
}

/** Owner/admin status check; asks the provider when still pending. */
export async function groupPixStatus(caller: SupabaseClient<Database>, paymentId: string): Promise<HubPixView> {
  const { data: row, error } = await (caller as any).from("hub_fee_payments").select("*").eq("id", paymentId).maybeSingle();
  if (error || !row) throw new Error("Pagamento não encontrado.");
  if (row.status === "pending" && row.mercadopago_id) {
    await confirmGroupPixByReference(row.reference, row.mercadopago_id).catch((e) => console.error("[hub-pix] status", e));
    const { data: fresh } = await (caller as any).from("hub_fee_payments").select("*").eq("id", paymentId).maybeSingle();
    return view(fresh ?? row);
  }
  return view(row);
}
