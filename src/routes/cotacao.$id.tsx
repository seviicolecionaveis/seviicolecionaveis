import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { useAuth } from "@/hooks/useAuth";
import { QuoteShell } from "@/components/QuoteShell";
import { QuoteCardImage } from "@/components/QuoteCardImage";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  readJapaneseQuote,
  selectJapaneseQuote,
  checkoutJapaneseQuote,
} from "@/lib/japanese-quotes.functions";
import {
  quoteCode,
  quoteMoney,
  quoteStatus,
  QUOTE_STATUS_LABELS,
  selectedQuoteTotal,
} from "@/lib/japanese-quotes";
export const Route = createFileRoute("/cotacao/$id")({
  head: () => ({
    meta: [
      { title: "Sua cotação — Sevii Colecionáveis" },
      { name: "description", content: "Acompanhe sua cotação de cartas japonesas." },
      { name: "robots", content: "noindex,nofollow" },
      { name: "referrer", content: "no-referrer" },
      { property: "og:title", content: "Cotação — Sevii Colecionáveis" },
      { property: "og:description", content: "Acompanhamento privado de cotação." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: QuotePage,
});
function QuotePage() {
  const { user } = useAuth();
  const navigate = Route.useNavigate();
  const checkout = useServerFn(checkoutJapaneseQuote);
  const close = useMutation({
    mutationFn: checkout,
    onSuccess: (result) => navigate({ to: "/pay/$orderId", params: { orderId: result.orderId } }),
    onError: (e) => toast.error(e.message),
  });
  const { id } = Route.useParams();
  const [token, setToken] = useState("");
  const [ready, setReady] = useState(false);
  const [ids, setIds] = useState<string[]>([]);
  const [modal, setModal] = useState(false);
  const [agreed, setAgreed] = useState(false);
  useEffect(() => {
    setToken(window.location.hash.slice(1));
    setReady(true);
  }, [id]);
  const read = useServerFn(readJapaneseQuote);
  const select = useServerFn(selectJapaneseQuote);
  const qc = useQueryClient();
  const query = useQuery({
    queryKey: ["quote", id, token],
    queryFn: () => read({ data: { id, token } }),
    enabled: ready && !!token,
    retry: false,
    refetchInterval: 60000,
  });
  const save = useMutation({
    mutationFn: select,
    onSuccess: () => {
      toast.success("Sua seleção foi salva. Não houve cobrança.");
      qc.invalidateQueries({ queryKey: ["quote", id] });
    },
    onError: (e) => toast.error(e.message),
  });
  const q = query.data;
  useEffect(() => {
    if (q) setIds(q.items.filter((i) => i.selected).map((i) => i.id));
  }, [q?.selected_at]);
  const status = q ? quoteStatus(q) : "pending";
  return (
    <QuoteShell>
      <main className="mx-auto max-w-4xl p-4 py-8 sm:p-8">
        <Link to="/encomendas" className="text-sm underline">
          ← Encomendas
        </Link>
        <h1 className="text-3xl font-bold mt-4">Cotação #{quoteCode(id)}</h1>
        {!ready || query.isLoading ? (
          <p className="py-8">Carregando cotação…</p>
        ) : !token ? (
          <p role="alert" className="py-8">
            Use o link completo recebido após solicitar a cotação ou enviado pela loja.
          </p>
        ) : query.error ? (
          <div role="alert" className="py-8 space-y-3">
            <p>{query.error.message}</p>
            <Button onClick={() => query.refetch()}>Tentar novamente</Button>
          </div>
        ) : (
          q && (
            <>
              <div className="my-5 rounded-xl border border-border bg-card p-5 space-y-2">
                <p className="font-semibold">{QUOTE_STATUS_LABELS[status]}</p>
                <p>Olá, {q.customer_name}.</p>
                {status === "pending" ? (
                  <p>
                    Recebemos sua solicitação. A loja responderá manualmente pelo WhatsApp em até 24
                    horas.
                  </p>
                ) : (
                  <p>
                    Validade:{" "}
                    {q.expires_at
                      ? new Date(q.expires_at).toLocaleString("pt-BR", {
                          timeZone: "America/Fortaleza",
                        })
                      : "—"}{" "}
                    (Fortaleza). A cotação vale por 24 horas após o envio.
                  </p>
                )}
                {status === "expired" && (
                  <p role="alert" className="text-destructive">
                    O prazo terminou. Entre em contato com a loja para uma nova cotação.
                  </p>
                )}
              </div>
              <div className="space-y-3">
                {q.items.map((i) => (
                  <article
                    key={i.id}
                    className="grid grid-cols-[75px_minmax(0,1fr)_auto] items-center gap-3 rounded-xl border border-border bg-card p-3"
                  >
                    <QuoteCardImage
                      src={i.image_url}
                      name={i.card_name}
                      setId={i.set_id}
                      number={i.card_number}
                    />
                    <div className="min-w-0">
                      <h2 className="font-semibold">{i.card_name}</h2>
                      <p className="text-sm text-muted-foreground">
                        {i.set_id} · #{i.card_number} · {i.finish}
                      </p>
                      <p className="font-semibold mt-2">
                        {i.unavailable
                          ? "Indisponível"
                          : status === "pending" || i.price_cents === null
                            ? "Aguardando cotação"
                            : quoteMoney(i.price_cents)}
                      </p>
                    </div>
                    {status !== "pending" && (
                      <input
                        type="checkbox"
                        className="size-5 accent-primary"
                        aria-label={`Selecionar ${i.card_name} ${i.finish}`}
                        checked={ids.includes(i.id)}
                        disabled={
                          status !== "quoted" ||
                          !!q.order_id ||
                          i.unavailable ||
                          i.price_cents === null
                        }
                        onChange={(e) =>
                          setIds(e.target.checked ? [...ids, i.id] : ids.filter((x) => x !== i.id))
                        }
                      />
                    )}
                  </article>
                ))}
              </div>
              {q.order_id && (
                <p className="mt-4">
                  <Link
                    to="/orders/$orderId"
                    params={{ orderId: q.order_id }}
                    className="font-semibold underline"
                  >
                    Acompanhar pedido da encomenda
                  </Link>
                </p>
              )}
              {status === "quoted" && (
                <div className="mt-6 rounded-xl border border-border bg-card p-5 space-y-4">
                  <p className="text-lg font-bold">
                    Total selecionado: {quoteMoney(selectedQuoteTotal(q.items, ids))}
                  </p>
                  <Button
                    disabled={!ids.length || save.isPending || !!q.order_id}
                    onClick={() => save.mutate({ data: { id, token, ids } })}
                  >
                    Salvar cartas selecionadas
                  </Button>
                  <Button
                    variant="outline"
                    className="ml-2"
                    disabled={!ids.length}
                    onClick={() => {
                      setAgreed(false);
                      setModal(true);
                    }}
                  >
                    Ir para Checkout / Pagar
                  </Button>
                </div>
              )}
            </>
          )
        )}
        <Dialog open={modal} onOpenChange={setModal}>
          <DialogContent className="max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>Termos e Condições de Encomenda – Sevii Colecionáveis</DialogTitle>
              <DialogDescription>
                Antes de finalizar o pagamento, leia e confirme as condições abaixo para a sua
                encomenda de cartas avulsas em japonês.
              </DialogDescription>
            </DialogHeader>
            <div className="text-sm space-y-3">
              <p>
                <strong>Processamento do pedido:</strong> A encomenda será realizada junto aos
                nossos fornecedores em até 24 horas após a confirmação do pagamento.
              </p>
              <p>
                <strong>Indisponibilidade de estoque:</strong> Caso alguma carta não esteja mais
                disponível nos fornecedores no momento da compra, o valor correspondente será
                integralmente reembolsado na mesma forma de pagamento original.
              </p>
              <p>
                <strong>Prazo de entrega:</strong> O prazo médio estimado para a chegada das cartas
                é de 60 a 90 dias corridos.
              </p>
              <p>
                <strong>Possíveis atrasos:</strong> Podem ocorrer eventuais atrasos no prazo de
                entrega por conta da transportadora ou trâmites logísticos externos.
              </p>
              <p>
                <strong>Acompanhamento:</strong> Você poderá acompanhar todas as atualizações de
                status diretamente na página do seu pedido.
              </p>
            </div>
            <label className="flex items-start gap-3 text-sm">
              <input
                className="mt-1 size-4 accent-primary"
                type="checkbox"
                checked={agreed}
                onChange={(e) => setAgreed(e.target.checked)}
              />
              Li e concordo com os termos e condições de encomenda acima.
            </label>
            <p className="text-sm text-muted-foreground">
              Ao confirmar, criaremos um pedido apenas com as cartas selecionadas. O pagamento é
              feito em uma etapa separada, com Pix ou cartão. Frete e recebimento serão definidos
              posteriormente.
            </p>
            {!user ? (
              <Link
                to="/auth"
                search={{ redirect: `/cotacao/${id}#${token}` }}
                className="text-sm font-semibold underline"
              >
                Entre na sua conta para pagar
              </Link>
            ) : (
              <Button
                disabled={!agreed || close.isPending}
                onClick={() =>
                  close.mutate({
                    data: { id, token, ids, agreed: true, termsVersion: "2026-12-28" },
                  })
                }
              >
                {close.isPending ? "Preparando pedido…" : "Confirmar e ir para pagamento"}
              </Button>
            )}
          </DialogContent>
        </Dialog>
      </main>
    </QuoteShell>
  );
}
