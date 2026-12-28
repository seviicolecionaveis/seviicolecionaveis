import { createFileRoute, useRouter, type ErrorComponentProps } from "@tanstack/react-router";
import { useState } from "react";
import { useSuspenseQuery, useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { toast } from "sonner";
import { PackageSearch, Trash2 } from "lucide-react";
import { QuoteShell } from "@/components/QuoteShell";
import { QuoteCardImage } from "@/components/QuoteCardImage";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { japaneseSetsOptions, japaneseCardsOptions } from "@/lib/japanese-catalog";
import {
  QUOTE_FINISHES,
  QUOTE_CATEGORIES,
  QUOTE_LIMIT,
  QUOTE_PAGE_SIZES,
  quotePageSize,
  type QuoteSelection,
} from "@/lib/japanese-quotes";
import { submitJapaneseQuote } from "@/lib/japanese-quotes.functions";
const searchSchema = z.object({
  set: z.string().optional(),
  q: z.string().optional(),
  category: z.string().optional(),
  finish: z.string().optional(),
  page: z.number().default(1).catch(1),
  per: z.number().optional().catch(undefined),
});
export const Route = createFileRoute("/encomendas")({
  validateSearch: searchSchema,
  loaderDeps: ({ search }) => ({
    set: search.set,
    q: search.q,
    category: search.category,
    page: search.page,
    per: search.per,
  }),
  loader: async ({ context, deps }) => {
    await Promise.all([
      context.queryClient.ensureQueryData(japaneseSetsOptions()),
      context.queryClient.ensureQueryData(japaneseCardsOptions(deps)),
    ]);
  },
  head: () => ({
    meta: [
      { title: "Encomendas japonesas — Sevii Colecionáveis" },
      {
        name: "description",
        content: "Selecione até 10 cartas japonesas para solicitar uma cotação à Sevii.",
      },
      { property: "og:title", content: "Encomendas japonesas — Sevii Colecionáveis" },
      {
        property: "og:description",
        content: "Cartas japonesas sob encomenda, com cotação manual em até 24h.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  errorComponent: CatalogError,
  notFoundComponent: () => (
    <QuoteShell>
      <p className="p-8">Catálogo não encontrado.</p>
    </QuoteShell>
  ),
  pendingComponent: () => (
    <QuoteShell>
      <p className="p-8">Carregando catálogo japonês…</p>
    </QuoteShell>
  ),
  component: EncomendasPage,
});
function CatalogError({ error }: ErrorComponentProps) {
  const router = useRouter();
  return (
    <QuoteShell>
      <div className="p-8 space-y-4">
        <h1 className="text-2xl font-bold">Catálogo indisponível</h1>
        <p role="alert">{error instanceof Error ? error.message : "Tente novamente."}</p>
        <Button onClick={() => router.invalidate()}>Tentar novamente</Button>
      </div>
    </QuoteShell>
  );
}
function EncomendasPage() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const { data: sets } = useSuspenseQuery(japaneseSetsOptions());
  const { data: catalog } = useSuspenseQuery(japaneseCardsOptions(search));
  const per = quotePageSize(search.per);
  const [selection, setSelection] = useState<QuoteSelection[]>([]);
  const [finishes, setFinishes] = useState<Record<string, string>>({});
  const [name, setName] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [trap, setTrap] = useState("");
  const [draft, setDraft] = useState(search.q ?? "");
  const submit = useServerFn(submitJapaneseQuote);
  const mutation = useMutation({
    mutationFn: submit,
    onSuccess: (result) => {
      toast.success("Cotação recebida! Responderemos pelo WhatsApp em até 24h.");
      navigate({ to: "/cotacao/$id", params: { id: result.id }, hash: result.token });
    },
    onError: (e) => toast.error(e.message),
  });
  const update = (value: Partial<z.infer<typeof searchSchema>>) =>
    navigate({ to: ".", search: (prev) => ({ ...prev, ...value, page: 1 }) });
  function add(card: (typeof catalog.cards)[number]) {
    if (selection.length >= QUOTE_LIMIT) {
      toast.error("Você pode selecionar até 10 cartas por cotação.");
      return;
    }
    const finish =
      QUOTE_FINISHES.find((f) => f === (finishes[card.id] ?? search.finish)) ?? "Normal";
    if (selection.some((i) => i.cardId === card.id && i.finish === finish)) {
      toast.info("Esta carta e acabamento já estão na cotação.");
      return;
    }
    setSelection([
      ...selection,
      {
        cardId: card.id,
        setId: search.set ?? "",
        finish,
        name: card.name,
        number: card.localId,
        setName: catalog.setName,
        image: card.image,
      },
    ]);
  }
  return (
    <QuoteShell>
      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
        <div className="mb-6 space-y-2">
          <span className="inline-flex rounded-full bg-secondary px-3 py-1 text-xs font-semibold">
            Catálogo japonês · Sob encomenda
          </span>
          <h1 className="text-3xl font-bold">Encomendas</h1>
          <p className="text-muted-foreground">
            Escolha até 10 cartas. A Sevii consulta os fornecedores e responde pelo WhatsApp em até
            24 horas.
          </p>
          <p className="text-sm text-muted-foreground">
            Não é uma compra de estoque imediato. Imagens e dados variam conforme a cobertura da
            TCGdex; os nomes vêm em japonês.
          </p>
        </div>
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
          <section className="min-w-0">
            <div className="rounded-xl border border-border bg-card p-4 space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="space-y-1 text-sm font-medium">
                  Coleção japonesa
                  <Select value={search.set ?? ""} onValueChange={(v) => update({ set: v })}>
                    <SelectTrigger aria-label="Coleção japonesa">
                      <SelectValue placeholder="Escolha uma coleção" />
                    </SelectTrigger>
                    <SelectContent>
                      {sets.map((s) => (
                        <SelectItem key={s.id} value={s.id}>
                          {s.id} — {s.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </label>
                <form
                  className="space-y-1"
                  onSubmit={(e) => {
                    e.preventDefault();
                    update({ q: draft });
                  }}
                >
                  <label htmlFor="quote-search" className="text-sm font-medium">
                    Nome ou numeração
                  </label>
                  <div className="flex gap-2">
                    <Input
                      id="quote-search"
                      value={draft}
                      onChange={(e) => setDraft(e.target.value)}
                      placeholder="Nome em inglês, japonês ou número"
                    />
                    <Button type="submit" variant="secondary">
                      Buscar
                    </Button>
                  </div>
                </form>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="text-sm space-y-1">
                  Tipo de carta
                  <Select
                    value={search.category ?? "all"}
                    onValueChange={(v) => update({ category: v === "all" ? undefined : v })}
                  >
                    <SelectTrigger aria-label="Tipo de carta">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Todos os tipos</SelectItem>
                      {QUOTE_CATEGORIES.map((c) => (
                        <SelectItem key={c} value={c}>
                          {c}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </label>
                <label className="text-sm space-y-1">
                  Acabamento desejado
                  <Select
                    value={search.finish ?? "Normal"}
                    onValueChange={(v) => update({ finish: v })}
                  >
                    <SelectTrigger aria-label="Acabamento desejado">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {QUOTE_FINISHES.map((f) => (
                        <SelectItem key={f} value={f}>
                          {f}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </label>
              </div>
              <p className="text-xs text-muted-foreground">
                O acabamento é uma preferência para cotação; a disponibilidade será confirmada pela
                loja.
              </p>
            </div>
            {!search.set ? (
              <div className="rounded-xl border border-dashed border-border p-12 text-center mt-5">
                <PackageSearch className="mx-auto size-10 text-muted-foreground mb-3" />
                <h2 className="font-semibold">Escolha uma coleção para começar</h2>
                <p className="text-sm text-muted-foreground">
                  As cartas carregam somente quando você escolhe a coleção.
                </p>
              </div>
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-3 py-4">
                  <p className="text-sm text-muted-foreground">
                    {catalog.total} cartas encontradas · {catalog.setName}
                  </p>
                  <label className="flex items-center gap-2 text-sm">
                    Cartas por página
                    <Select
                      value={String(per)}
                      onValueChange={(v) => update({ per: Number(v) })}
                    >
                      <SelectTrigger aria-label="Cartas por página" className="w-24">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {QUOTE_PAGE_SIZES.map((n) => (
                          <SelectItem key={n} value={String(n)}>
                            {n}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </label>
                </div>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
                  {catalog.cards.map((card) => (
                    <article
                      key={card.id}
                      className="rounded-xl border border-border bg-card p-3 space-y-2"
                    >
                      <QuoteCardImage
                        key={card.image ?? card.id}
                        src={card.image}
                        name={card.name}
                        {...(search.set ? { setId: search.set } : {})}
                        number={card.localId}
                      />
                      <h2 className="text-sm font-semibold break-words">{card.name}</h2>
                      <p className="text-xs text-muted-foreground">
                        {search.set} · #{card.localId}
                      </p>
                      <Select
                        value={finishes[card.id] ?? search.finish ?? "Normal"}
                        onValueChange={(v) => setFinishes({ ...finishes, [card.id]: v })}
                      >
                        <SelectTrigger
                          aria-label={`Acabamento de ${card.name}`}
                          className="text-xs"
                        >
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {QUOTE_FINISHES.map((f) => (
                            <SelectItem key={f} value={f}>
                              {f}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <Button
                        className="w-full h-auto whitespace-normal text-xs"
                        onClick={() => add(card)}
                      >
                        Adicionar à cotação
                      </Button>
                    </article>
                  ))}
                </div>
                {catalog.total === 0 && (
                  <p className="p-8 text-center">Nenhuma carta encontrada com esses filtros.</p>
                )}
                <div className="flex justify-between items-center gap-2 py-5">
                  <Button
                    variant="outline"
                    disabled={search.page <= 1}
                    onClick={() =>
                      navigate({ to: ".", search: (p) => ({ ...p, page: p.page - 1 }) })
                    }
                  >
                    Anterior
                  </Button>
                  <span className="text-sm">Página {search.page}</span>
                  <Button
                    variant="outline"
                    disabled={search.page * per >= catalog.total}
                    onClick={() =>
                      navigate({ to: ".", search: (p) => ({ ...p, page: p.page + 1 }) })
                    }
                  >
                    Próxima
                  </Button>
                </div>
              </>
            )}
          </section>
          <aside className="lg:sticky lg:top-5 h-fit rounded-xl border border-border bg-card p-5 space-y-4">
            <h2 className="text-xl font-bold">Carrinho de cotação</h2>
            <p className="font-semibold" aria-live="polite">
              {selection.length}/10 cartas selecionadas
            </p>
            <progress value={selection.length} max={10} className="w-full accent-primary" />
            {!selection.length && (
              <p className="text-sm text-muted-foreground">Sua seleção está vazia.</p>
            )}
            <ul className="space-y-3">
              {selection.map((i) => (
                <li
                  key={`${i.cardId}:${i.finish}`}
                  className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 border-b border-border pb-3"
                >
                  <div className="text-sm min-w-0">
                    <p className="font-semibold">{i.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {i.setId} #{i.number} · {i.finish}
                    </p>
                  </div>
                  <Button
                    size="icon"
                    variant="ghost"
                    aria-label={`Remover ${i.name} ${i.finish}`}
                    onClick={() => setSelection(selection.filter((x) => x !== i))}
                  >
                    <Trash2 className="size-4" />
                  </Button>
                </li>
              ))}
            </ul>
            <div className="text-sm rounded-lg bg-secondary p-3">
              <p>
                Resposta em até <strong>24 horas</strong>, manualmente pelo WhatsApp.
              </p>
              <p className="mt-2">
                Após o envio dos valores, a cotação vale por <strong>24 horas</strong>.
              </p>
            </div>
            <form
              className="space-y-3"
              onSubmit={(e) => {
                e.preventDefault();
                mutation.mutate({
                  data: {
                    name,
                    whatsapp,
                    trap,
                    items: selection.map(({ cardId, setId, finish }) => ({
                      cardId,
                      setId,
                      finish,
                    })),
                  },
                });
              }}
            >
              <label className="block text-sm space-y-1">
                Nome
                <Input
                  required
                  minLength={2}
                  maxLength={160}
                  autoComplete="name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </label>
              <label className="block text-sm space-y-1">
                WhatsApp com DDD
                <Input
                  required
                  type="tel"
                  autoComplete="tel"
                  value={whatsapp}
                  onChange={(e) => setWhatsapp(e.target.value)}
                  placeholder="79 99999-9999"
                />
              </label>
              <input
                aria-hidden="true"
                tabIndex={-1}
                className="hidden"
                value={trap}
                onChange={(e) => setTrap(e.target.value)}
                autoComplete="off"
              />
              <Button
                type="submit"
                className="w-full"
                disabled={!selection.length || mutation.isPending}
              >
                {mutation.isPending ? "Enviando…" : "Enviar cotação"}
              </Button>
            </form>
            <p className="text-xs text-muted-foreground">
              Não há cobrança nesta etapa. Guarde o link exclusivo de acompanhamento após enviar.
            </p>
          </aside>
        </div>
      </main>
    </QuoteShell>
  );
}
