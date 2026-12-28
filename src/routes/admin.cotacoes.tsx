import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient, useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { toast } from "sonner";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "@/components/ui/select";
import {
  listJapaneseQuotes,
  getJapaneseSets,
  refreshJapaneseQuoteImages,
  syncJapaneseCardNames,
} from "@/lib/japanese-quotes.functions";
import { quoteCode, quoteStatus, QUOTE_STATUS_LABELS } from "@/lib/japanese-quotes";
export const Route = createFileRoute("/admin/cotacoes")({
  validateSearch: z.object({ status: z.string().optional(), page: z.number().default(1).catch(1) }),
  head: () => ({
    meta: [
      { title: "Cotações — Admin Sevii" },
      { name: "description", content: "Gerencie solicitações de cartas japonesas." },
      { property: "og:title", content: "Cotações — Admin Sevii" },
      { property: "og:description", content: "Gestão de preços e envio manual de cotações." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: QuotesPage,
});
function QuotesPage() {
  const { isAdmin } = useAuth();
  const s = Route.useSearch();
  const nav = Route.useNavigate();
  const qc = useQueryClient();
  const list = useServerFn(listJapaneseQuotes);
  const sync = useServerFn(getJapaneseSets);
  const page = Math.max(1, s.page);
  const query = useQuery({
    queryKey: ["admin-quotes", s.status, page],
    queryFn: () => list({ data: { status: s.status, page } }),
    enabled: isAdmin,
  });
  const syncNames = useServerFn(syncJapaneseCardNames);
  const refresh = useMutation({
    mutationFn: async () => {
      const names = await syncNames();
      return { sets: await sync(), names };
    },
    onSuccess: ({ sets, names }) => {
      qc.setQueryData(["japanese-sets"], sets);
      qc.invalidateQueries({ queryKey: ["japanese-cards"] });
      toast.success(
        `${sets.length} coleções de Sun & Moon em diante disponíveis. ${names.sets} nomes de coleções e ${names.added} nomes de cartas em inglês adicionados.` +
          (names.remaining ? ` Clique de novo para traduzir mais ${names.remaining} coleções.` : ""),
      );
    },
    onError: (e) => toast.error(e.message),
  });
  const fixImages = useServerFn(refreshJapaneseQuoteImages);
  const images = useMutation({
    mutationFn: () => fixImages(),
    onSuccess: (r) => {
      qc.invalidateQueries({ queryKey: ["admin-quote"] });
      toast.success(
        `${r.updated} de ${r.total} imagens atualizadas.` +
          (r.withoutImage
            ? ` ${r.withoutImage} cartas seguem sem imagem nas fontes; clique novamente para tentar de novo.`
            : ""),
      );
    },
    onError: (e) => toast.error(e.message),
  });
  if (!isAdmin) return <p className="p-6">Acesso exclusivo para administradores.</p>;
  return (
    <div className="mx-auto max-w-5xl p-4 sm:p-8">
      <div className="flex flex-wrap justify-between gap-3 mb-6">
        <div>
          <h1 className="text-2xl font-bold">Cotações</h1>
          <p className="text-sm text-muted-foreground">
            Cartas japonesas sob encomenda · Resposta em até 24h
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" disabled={images.isPending} onClick={() => images.mutate()}>
            {images.isPending ? "Atualizando…" : "Atualizar imagens"}
          </Button>
          <Button
            variant="outline"
            disabled={refresh.isPending}
            onClick={() => refresh.mutate()}
          >
            {refresh.isPending ? "Sincronizando…" : "Sincronizar novas coleções"}
          </Button>
        </div>
      </div>
      <p className="text-xs text-muted-foreground mb-4">
        Novas coleções são consultadas na TCGdex, sem alteração de código. Os dados do catálogo
        ficam atualizados por até uma hora.
      </p>
      <Select
        value={s.status ?? "all"}
        onValueChange={(v) =>
          nav({ to: ".", search: { status: v === "all" ? undefined : v, page: 1 } })
        }
      >
        <SelectTrigger className="max-w-sm" aria-label="Status da cotação">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">Todos os status</SelectItem>
          {Object.entries(QUOTE_STATUS_LABELS).map(([key, label]) => (
            <SelectItem key={key} value={key}>
              {label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {query.isLoading ? (
        <p className="py-8">Carregando cotações…</p>
      ) : query.error ? (
        <div role="alert" className="py-6">
          <p>{query.error.message}</p>
          <Button onClick={() => query.refetch()}>Tentar novamente</Button>
        </div>
      ) : (
        <>
          <p className="text-sm text-muted-foreground py-4">
            {query.data?.total ?? 0} solicitações
          </p>
          <div className="space-y-3">
            {query.data?.quotes.map((q) => (
              <Link
                key={q.id}
                to="/admin/cotacoes/$id"
                params={{ id: q.id }}
                className="block rounded-xl border border-border bg-card p-4 hover:bg-secondary"
              >
                <div className="flex flex-wrap justify-between gap-2">
                  <h2 className="font-semibold">
                    #{quoteCode(q.id)} · {q.customer_name}
                  </h2>
                  <span className="text-sm">{QUOTE_STATUS_LABELS[quoteStatus(q)]}</span>
                </div>
                <p className="text-sm text-muted-foreground mt-1">
                  {q.customer_whatsapp} ·{" "}
                  {new Date(q.created_at).toLocaleString("pt-BR", {
                    timeZone: "America/Fortaleza",
                  })}
                </p>
                {q.selected_at && (
                  <p className="text-xs mt-2">Cliente salvou sua seleção · Ainda não é pagamento</p>
                )}
              </Link>
            ))}
          </div>
          {!query.data?.quotes.length && (
            <p className="p-8 text-center">Nenhuma cotação neste filtro.</p>
          )}
          <div className="flex gap-4 items-center mt-6">
            <Button
              variant="outline"
              disabled={page === 1}
              onClick={() => nav({ to: ".", search: (prev) => ({ ...prev, page: page - 1 }) })}
            >
              Anterior
            </Button>
            <p>Página {page}</p>
            <Button
              variant="outline"
              disabled={page * 30 >= (query.data?.total ?? 0)}
              onClick={() => nav({ to: ".", search: (prev) => ({ ...prev, page: page + 1 }) })}
            >
              Próxima
            </Button>
          </div>
        </>
      )}
    </div>
  );
}
