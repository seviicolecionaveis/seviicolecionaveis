import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Check, Copy } from "lucide-react";
import { copyToClipboard } from "@/lib/clipboard";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { QuoteCardImage } from "@/components/QuoteCardImage";
import {
  adminJapaneseQuote,
  priceJapaneseQuote,
  linkJapaneseQuote,
} from "@/lib/japanese-quotes.functions";
import {
  quoteCode,
  quoteStatus,
  QUOTE_STATUS_LABELS,
  quoteMessage,
  quoteMoney,
  selectedQuoteTotal,
} from "@/lib/japanese-quotes";
export const Route = createFileRoute("/admin/cotacoes_/$id")({
  head: () => ({
    meta: [
      { title: "Editar cotação — Admin Sevii" },
      { name: "description", content: "Preencha os preços e envie a cotação pelo WhatsApp." },
      { property: "og:title", content: "Cotação — Admin Sevii" },
      { property: "og:description", content: "Preços de cartas japonesas sob encomenda." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: QuoteEditor,
});
function QuoteEditor() {
  const { isAdmin } = useAuth();
  const { id } = Route.useParams();
  const qc = useQueryClient();
  const get = useServerFn(adminJapaneseQuote);
  const price = useServerFn(priceJapaneseQuote);
  const link = useServerFn(linkJapaneseQuote);
  const query = useQuery({
    queryKey: ["admin-quote", id],
    queryFn: () => get({ data: { id } }),
    enabled: isAdmin,
  });
  const q = query.data;
  const [values, setValues] = useState<Record<string, { value: string; unavailable: boolean }>>({});
  const [message, setMessage] = useState("");
  const [copiedItem, setCopiedItem] = useState<string | null>(null);
  useEffect(() => {
    if (q)
      setValues(
        Object.fromEntries(
          q.items.map((i) => [
            i.id,
            {
              value: i.price_cents === null ? "" : (i.price_cents / 100).toFixed(2),
              unavailable: i.unavailable,
            },
          ]),
        ),
      );
  }, [q]);
  const mutation = useMutation({
    mutationFn: price,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin-quote", id] });
      qc.invalidateQueries({ queryKey: ["admin-quotes"] });
      toast.success("Cotação salva. O WhatsApp é enviado manualmente por você.");
    },
    onError: (e) => toast.error(e.message),
  });
  const generate = useMutation({
    mutationFn: link,
    onSuccess: ({ token }) => {
      if (q) setMessage(quoteMessage(q, `${window.location.origin}/cotacao/${id}#${token}`));
    },
    onError: (e) => toast.error(e.message),
  });
  const save = (send: boolean) => {
    if (!q) return;
    const items = q.items.map((i) => {
      const v = values[i.id];
      return {
        id: i.id,
        price_cents: v?.value ? Math.round(Number(v.value.replace(",", ".")) * 100) : null,
        unavailable: v?.unavailable ?? false,
      };
    });
    if (
      items.some(
        (i) =>
          !i.unavailable &&
          i.price_cents !== null &&
          (!Number.isSafeInteger(i.price_cents) || i.price_cents <= 0),
      )
    ) {
      toast.error("Informe valores maiores que zero.");
      return;
    }
    if (send && items.some((i) => !i.unavailable && i.price_cents === null)) {
      toast.error("Preencha o preço ou marque a carta como indisponível.");
      return;
    }
    mutation.mutate({ data: { id, items, send } });
  };
  if (!isAdmin) return <p className="p-6">Acesso exclusivo para administradores.</p>;
  if (query.isLoading) return <p className="p-8">Carregando cotação…</p>;
  if (query.error)
    return (
      <div className="p-8" role="alert">
        <p>{query.error.message}</p>
        <Button onClick={() => query.refetch()}>Tentar novamente</Button>
      </div>
    );
  if (!q) return <p className="p-8">Cotação não encontrada.</p>;
  const status = quoteStatus(q);
  const editable = status === "pending";
  return (
    <div className="mx-auto max-w-4xl p-4 sm:p-8">
      <Link to="/admin/cotacoes" className="text-sm underline">
        ← Cotações
      </Link>
      <h1 className="text-2xl font-bold mt-4">Cotação #{quoteCode(id)}</h1>
      <div className="rounded-xl border border-border bg-card p-4 my-5">
        <p className="font-semibold">
          {q.customer_name} · {q.customer_whatsapp}
        </p>
        <p className="text-sm mt-1">{QUOTE_STATUS_LABELS[status]}</p>
        {q.expires_at && (
          <p className="text-sm text-muted-foreground">
            Validade:{" "}
            {new Date(q.expires_at).toLocaleString("pt-BR", { timeZone: "America/Fortaleza" })}
          </p>
        )}
      </div>
      <div className="space-y-3">
        {q.items.map((i) => (
          <article
            key={i.id}
            className="grid grid-cols-[65px_minmax(0,1fr)] sm:grid-cols-[85px_minmax(0,1fr)_160px] gap-3 rounded-xl border border-border bg-card p-4"
          >
            <QuoteCardImage
              key={i.image_url ?? i.id}
              src={i.image_url}
              name={i.card_name}
              setId={i.set_id}
              number={i.card_number}
            />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-semibold">{i.card_name}</h2>
                <button
                  type="button"
                  title="Copiar nome e numeração"
                  aria-label={`Copiar nome e numeração ${i.card_name} #${i.card_number}`}
                  className="inline-flex shrink-0 items-center gap-1 rounded border border-border bg-secondary/70 px-1.5 py-0.5 text-xs font-semibold text-foreground transition hover:bg-secondary hover:border-primary"
                  onClick={async () => {
                    const ok = await copyToClipboard(`${i.card_name} #${i.card_number}`);
                    if (!ok) {
                      toast.error("Não foi possível copiar o nome e a numeração");
                      return;
                    }
                    setCopiedItem(i.id);
                    toast.success(`${i.card_name} #${i.card_number} copiado`);
                  }}
                >
                  <span>#{i.card_number}</span>
                  {copiedItem === i.id ? (
                    <Check className="h-3 w-3 text-condition-mint" />
                  ) : (
                    <Copy className="h-3 w-3 opacity-60" />
                  )}
                </button>
              </div>
              <p className="text-sm text-muted-foreground">
                {i.set_id} — {i.set_name}
              </p>
              <p className="text-sm text-muted-foreground">
                Japonês
              </p>
              {i.selected && <p className="text-xs font-semibold mt-2">Selecionada pelo cliente</p>}
            </div>
            <div className="col-span-2 sm:col-span-1 space-y-2">
              <label className="text-sm">
                Valor (R$)
                <Input
                  aria-label={`Preço de ${i.card_name}`}
                  type="text"
                  inputMode="decimal"
                  disabled={!editable || values[i.id]?.unavailable}
                  value={values[i.id]?.value ?? ""}
                  onChange={(e) =>
                    setValues({
                      ...values,
                      [i.id]: {
                        value: e.target.value,
                        unavailable: values[i.id]?.unavailable ?? false,
                      },
                    })
                  }
                />
              </label>
              <label className="flex gap-2 text-sm">
                <input
                  type="checkbox"
                  className="accent-primary"
                  aria-label={`Indisponível ${i.card_name}`}
                  checked={values[i.id]?.unavailable ?? false}
                  disabled={!editable}
                  onChange={(e) =>
                    setValues({
                      ...values,
                      [i.id]: { value: values[i.id]?.value ?? "", unavailable: e.target.checked },
                    })
                  }
                />
                Indisponível
              </label>
            </div>
          </article>
        ))}
      </div>
      <p className="font-semibold my-5">
        Total selecionado pelo cliente:{" "}
        {quoteMoney(
          selectedQuoteTotal(
            q.items,
            q.items.filter((i) => i.selected).map((i) => i.id),
          ),
        )}
      </p>
      {editable ? (
        <div className="flex flex-wrap gap-3">
          <Button variant="outline" disabled={mutation.isPending} onClick={() => save(false)}>
            Salvar cotação
          </Button>
          <Button disabled={mutation.isPending} onClick={() => save(true)}>
            Marcar como enviada / Iniciar validade de 24h
          </Button>
          <p className="w-full text-xs text-muted-foreground">
            Esta ação inicia a validade e congela os preços. Ela não envia mensagem automaticamente.
            Depois gere e copie a mensagem.
          </p>
        </div>
      ) : (
        status === "quoted" && (
          <div className="space-y-4">
            <Button disabled={generate.isPending} onClick={() => generate.mutate({ data: { id } })}>
              Gerar mensagem com link
            </Button>
            {message && (
              <>
                <textarea
                  aria-label="Mensagem da cotação"
                  readOnly
                  value={message}
                  rows={12}
                  className="w-full rounded-lg border border-border bg-background p-3 text-sm"
                />
                <div className="flex gap-3 flex-wrap">
                  <Button
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(message);
                        toast.success("Mensagem copiada.");
                      } catch {
                        toast.error("Selecione e copie o texto da mensagem.");
                      }
                    }}
                  >
                    Copiar mensagem
                  </Button>
                  <Button variant="outline" asChild>
                    <a
                      href={`https://wa.me/${q.customer_whatsapp?.startsWith("55") ? q.customer_whatsapp : "55" + q.customer_whatsapp}?text=${encodeURIComponent(message)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      Enviar via WhatsApp
                    </a>
                  </Button>
                </div>
                <p className="text-xs text-muted-foreground">
                  Confira a mensagem e envie manualmente no WhatsApp. Gerar outro link não reinicia
                  as 24h.
                </p>
              </>
            )}
          </div>
        )
      )}
    </div>
  );
}
