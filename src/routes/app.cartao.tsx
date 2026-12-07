/* eslint-disable @typescript-eslint/no-explicit-any -- o SDK do Mercado Pago não tem tipos */
import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { getMercadoPagoPublicKey } from "@/utils/payments.functions";

// Pagamento com cartão para o app Sevii. O app abre esta página numa WebView
// e injeta, antes de carregar, window.__SEVII_APP__ com o login do cliente e o
// checkout. O formulário é o oficial do Mercado Pago (Card Payment Brick): o
// número do cartão vira um token no próprio Mercado Pago, e só o token vai para
// /api/public/app/orders/card. O resultado volta ao app por postMessage.

type AppCardInit = {
  token: string;
  checkout: Record<string, unknown>;
  amountCents: number;
  payerEmail?: string | null;
};

type AppMessage =
  | { type: "ready" }
  | {
      type: "result";
      orderId: string;
      status: "approved" | "in_process" | "rejected";
      statusDetail?: string | null;
    }
  | { type: "error"; message: string }
  | { type: "cancel" };

declare global {
  interface Window {
    __SEVII_APP__?: AppCardInit;
    ReactNativeWebView?: { postMessage: (data: string) => void };
  }
}

function send(msg: AppMessage) {
  window.ReactNativeWebView?.postMessage(JSON.stringify(msg));
}

let sdkPromise: Promise<void> | null = null;
function loadSdk(): Promise<void> {
  if ((window as any).MercadoPago) return Promise.resolve();
  if (sdkPromise) return sdkPromise;
  sdkPromise = new Promise<void>((resolve, reject) => {
    const s = document.createElement("script");
    s.src = "https://sdk.mercadopago.com/js/v2";
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => {
      sdkPromise = null;
      reject(new Error("Falha ao carregar o formulário do Mercado Pago."));
    };
    document.head.appendChild(s);
  });
  return sdkPromise;
}

export const Route = createFileRoute("/app/cartao")({
  head: () => ({
    meta: [{ title: "Pagamento com cartão — Sevii" }, { name: "robots", content: "noindex" }],
  }),
  component: AppCardPage,
});

function AppCardPage() {
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const controllerRef = useRef<any>(null);

  useEffect(() => {
    let cancelled = false;
    const init = window.__SEVII_APP__;
    if (!init?.token || !init.checkout || !(init.amountCents > 0)) {
      setLoading(false);
      setErr("Abra esta página pelo app Sevii.");
      return;
    }
    (async () => {
      try {
        const { publicKey } = await getMercadoPagoPublicKey();
        await loadSdk();
        if (cancelled) return;
        const mp = new (window as any).MercadoPago(publicKey, { locale: "pt-BR" });
        const controller = await mp.bricks().create("cardPayment", "mp-card-brick-container", {
          initialization: {
            amount: init.amountCents / 100,
            payer: { email: init.payerEmail ?? undefined },
          },
          customization: {
            paymentMethods: { maxInstallments: 12 },
            visual: { style: { theme: "dark" } },
          },
          callbacks: {
            onReady: () => {
              if (cancelled) return;
              setLoading(false);
              send({ type: "ready" });
            },
            onError: (error: any) => {
              if (!cancelled) setErr(error?.message ?? "Erro no formulário de cartão.");
            },
            onSubmit: async (form: any) => {
              setSubmitting(true);
              setErr(null);
              try {
                const res = await fetch("/api/public/app/orders/card", {
                  method: "POST",
                  headers: {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${init.token}`,
                  },
                  body: JSON.stringify({
                    ...init.checkout,
                    card: {
                      token: form.token,
                      paymentMethodId: form.payment_method_id,
                      issuerId: form.issuer_id ? String(form.issuer_id) : null,
                      installments: Number(form.installments) || 1,
                      payerEmail: form.payer?.email ?? init.payerEmail ?? null,
                      payerCpf: form.payer?.identification?.number ?? null,
                    },
                  }),
                });
                const data = await res.json().catch(() => ({}));
                if (!res.ok) throw new Error(data?.error ?? "Erro ao processar o pagamento.");
                if (data.status === "rejected") {
                  setErr(
                    data.statusDetail ??
                      "Pagamento recusado pelo emissor. Confira os dados ou use outro cartão.",
                  );
                } else {
                  setDone(
                    data.status === "approved" ? "Pagamento aprovado!" : "Pagamento em análise.",
                  );
                }
                send({
                  type: "result",
                  orderId: data.orderId,
                  status: data.status,
                  statusDetail: data.statusDetail ?? null,
                });
              } catch (e: any) {
                const message = e?.message ?? "Erro ao processar o pagamento.";
                setErr(message);
                send({ type: "error", message });
              } finally {
                setSubmitting(false);
              }
            },
          },
        });
        if (cancelled) controller?.unmount?.();
        else controllerRef.current = controller;
      } catch (e: any) {
        if (cancelled) return;
        setLoading(false);
        setErr(e?.message ?? "Erro ao iniciar o pagamento.");
      }
    })();
    return () => {
      cancelled = true;
      try {
        controllerRef.current?.unmount?.();
      } catch {
        // formulário já desmontado
      }
    };
  }, []);

  return (
    <main className="mx-auto min-h-screen max-w-lg bg-background px-4 py-6 text-foreground">
      <h1 className="mb-1 text-xl font-bold">Pagamento com cartão</h1>
      <p className="mb-4 text-sm text-muted-foreground">
        Formulário seguro do Mercado Pago. Os dados do cartão não passam pelo app.
      </p>
      {loading && <p className="text-sm text-muted-foreground">Carregando formulário…</p>}
      {done && <p className="mb-4 rounded-md border border-border p-3 font-semibold">{done}</p>}
      {err && (
        <p className="mb-4 rounded-md border border-destructive p-3 text-sm text-destructive">
          {err}
        </p>
      )}
      <div id="mp-card-brick-container" style={{ display: done ? "none" : undefined }} />
      {submitting && <p className="mt-3 text-sm text-muted-foreground">Processando pagamento…</p>}
      {!done && (
        <button
          type="button"
          className="mt-4 w-full rounded-md border border-border py-2 text-sm"
          disabled={submitting}
          onClick={() => send({ type: "cancel" })}
        >
          Voltar ao app
        </button>
      )}
    </main>
  );
}
