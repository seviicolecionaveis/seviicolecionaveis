import { variantLabel } from "@/lib/card-variant";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { AlertTriangle, Bell, RefreshCw, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { StockAlertDialog } from "@/components/StockAlertDialog";
import { cartChangeText, useCart, type CartItem } from "@/hooks/useCart";
import { findCartAlternatives } from "@/lib/cart-check.functions";
import type { CartAlternative } from "@/lib/cart-alternatives";

const money = (value: number) => `R$ ${value.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}`;
/** O aviso de volta ao estoque existente cobre cartas e acessórios. */
const canAlert = (_item: CartItem) => true;
const actionClass =
  "inline-flex min-h-10 items-center justify-center gap-1.5 rounded-full border border-border px-3 text-xs font-semibold hover:bg-secondary";

/** Aviso no topo do carrinho e do checkout: tudo o que mudou sozinho fica visível até o "Entendi". */
export function CartChangesBanner({ className = "" }: { className?: string }) {
  const { items, unavailableItems, sinceLastVisit, acknowledgeChanges } = useCart();
  const soldOut = unavailableItems.filter((i) => !i.acked);
  const adjusted = items.filter((i) => i.qtyNotice || i.priceNotice);
  if (soldOut.length === 0 && adjusted.length === 0) return null;
  const n = soldOut.length;
  const soldOutText = n === 1
    ? "1 item do seu carrinho ficou sem estoque e foi removido do total. Veja as opções abaixo."
    : `${n} itens do seu carrinho ficaram sem estoque e foram removidos do total. Veja as opções abaixo.`;
  return (
    <div
      role="alert"
      className={`rounded-lg border-2 p-3 text-sm ${n > 0 ? "border-destructive bg-destructive/10" : "border-brand-gold bg-brand-gold/15"} ${className}`}
    >
      <p className="flex items-start gap-2 font-bold">
        <AlertTriangle className={`mt-0.5 h-4 w-4 shrink-0 ${n > 0 ? "text-destructive" : ""}`} />
        <span>{sinceLastVisit ? "Seu carrinho mudou desde a sua última visita." : n > 0 ? soldOutText : "Seu carrinho foi atualizado."}</span>
      </p>
      {sinceLastVisit && n > 0 && <p className="mt-1">{soldOutText}</p>}
      <ul className="mt-2 space-y-1 text-xs">
        {soldOut.map((i) => (
          <li key={i.id}><span className="font-semibold">{i.name}</span> — {cartChangeText("soldout", i.wantedQty ?? 0, 0)}</li>
        ))}
        {adjusted.map((i) => (
          <li key={i.id}>
            <span className="font-semibold">{i.name}</span>
            {i.qtyNotice && <> — {cartChangeText("qty", i.qtyNotice.from, i.qtyNotice.to)}</>}
            {i.priceNotice && (
              <> — preço atualizado: <s>{money(i.priceNotice.from / 100)}</s> → <strong>{money(i.priceNotice.to / 100)}</strong></>
            )}
          </li>
        ))}
      </ul>
      <button
        type="button"
        onClick={acknowledgeChanges}
        className="mt-3 inline-flex min-h-10 items-center rounded-full bg-foreground px-4 text-xs font-semibold text-background hover:bg-foreground/90"
      >
        Entendi
      </button>
    </div>
  );
}

/** Avisos de quantidade reduzida e preço alterado na linha de um item disponível. */
export function CartItemNotice({ item }: { item: CartItem }) {
  const [optionsOpen, setOptionsOpen] = useState(false);
  if (!item.qtyNotice && !item.priceNotice) return null;
  return (
    <div className="mt-1.5 space-y-1 text-[11px]">
      {item.qtyNotice && (
        <p className="font-semibold text-destructive">
          Você pediu {item.qtyNotice.from}, {item.qtyNotice.to === 1 ? "resta" : "restam"} {item.qtyNotice.to}.{" "}
          <button type="button" onClick={() => setOptionsOpen(true)} className="underline">
            Ver opções com o mesmo nome
          </button>
        </p>
      )}
      {item.priceNotice && (
        <p className="font-semibold">
          Preço atualizado: <s className="text-muted-foreground">{money(item.priceNotice.from / 100)}</s> → {money(item.priceNotice.to / 100)}
        </p>
      )}
      {optionsOpen && <AlternativesDialog item={item} onClose={() => setOptionsOpen(false)} />}
    </div>
  );
}

/** Seção "Itens indisponíveis": esgotados ficam à vista, fora do total, com as opções do cliente. */
export function UnavailableCartItems({ className = "" }: { className?: string }) {
  const { unavailableItems, remove, removeUnavailable, restore } = useCart();
  const [optionsFor, setOptionsFor] = useState<CartItem | null>(null);
  const [alertFor, setAlertFor] = useState<CartItem | null>(null);
  if (unavailableItems.length === 0) return null;
  return (
    <section aria-label="Itens indisponíveis" className={className}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-xs font-bold uppercase tracking-widest">Itens indisponíveis ({unavailableItems.length})</h4>
        <button type="button" onClick={removeUnavailable} className="min-h-10 text-xs font-semibold underline">
          Remover todos os indisponíveis
        </button>
      </div>
      <ul className="mt-2 space-y-4">
        {unavailableItems.map((i) => {
          const back = i.backInStock ?? 0;
          return (
            <li key={i.id} className="border-b border-border pb-4">
              <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-3">
                <img
                  src={i.image || "https://placehold.co/80x112/eee/999?text=?"}
                  alt={i.name}
                  className="h-20 w-14 rounded bg-secondary object-contain opacity-70 grayscale"
                  onError={(e) => { (e.currentTarget as HTMLImageElement).src = "https://placehold.co/80x112/eee/999?text=?"; }}
                />
                <div className="min-w-0">
                  {back > 0 ? (
                    <span className="inline-block rounded bg-condition-mint px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-background">
                      Voltou ao estoque
                    </span>
                  ) : (
                    <span className="inline-block rounded bg-destructive px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-destructive-foreground">
                      Esgotado
                    </span>
                  )}
                  <p className="mt-1 truncate text-sm font-semibold text-muted-foreground">{i.name}</p>
                  <p className="text-[10px] uppercase tracking-wider text-muted-foreground">{i.collection} • #{i.number}</p>
                  <p className="text-[10px] text-muted-foreground">{variantLabel(i.finish, i.ligaSubcategory)} · {i.language} · {i.condition}</p>
                  <p className="mt-1 text-[11px] text-muted-foreground">
                    Quantidade: 0 (você pediu {i.wantedQty ?? 1}) · fora do total
                  </p>
                </div>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                {back > 0 && (
                  <button type="button" onClick={() => restore(i.id)} className={`${actionClass} bg-foreground text-background hover:bg-foreground/90`}>
                    <RefreshCw className="h-3.5 w-3.5" /> Adicionar de novo
                  </button>
                )}
                <button type="button" onClick={() => setOptionsFor(i)} className={actionClass}>
                  Ver opções com o mesmo nome
                </button>
                {back === 0 && canAlert(i) && (
                  <button type="button" onClick={() => setAlertFor(i)} className={actionClass}>
                    <Bell className="h-3.5 w-3.5" /> Avisar quando voltar
                  </button>
                )}
                <button type="button" onClick={() => remove(i.id)} className={actionClass}>
                  <Trash2 className="h-3.5 w-3.5" /> Remover
                </button>
              </div>
            </li>
          );
        })}
      </ul>
      {optionsFor && (
        <AlternativesDialog
          item={optionsFor}
          onClose={() => setOptionsFor(null)}
          onAlert={canAlert(optionsFor) ? () => { setAlertFor(optionsFor); setOptionsFor(null); } : undefined}
        />
      )}
      {alertFor && (
        <StockAlertDialog
          open
          onClose={() => setAlertFor(null)}
          cardKey={alertFor.cardId}
          cardName={alertFor.name}
          cardCollection={alertFor.collection}
          cardNumber={alertFor.number}
        />
      )}
    </section>
  );
}

/** Opções em estoque com o mesmo nome; a troca é sempre uma escolha do cliente. */
function AlternativesDialog({ item, onClose, onAlert }: { item: CartItem; onClose: () => void; onAlert?: (() => void) | undefined }) {
  const { swap } = useCart();
  const find = useServerFn(findCartAlternatives);
  const query = useQuery({
    queryKey: ["cart-alternatives", item.id],
    queryFn: () => find({
      data: {
        line: {
          id: item.id, cardId: item.cardId, name: item.name, collection: item.collection, number: item.number,
          finish: item.finish, language: item.language, condition: item.condition, ligaSubcategory: item.ligaSubcategory ?? null, unitPrice: item.unitPrice,
        },
      },
    }),
    staleTime: 0,
    gcTime: 0,
  });
  const wanted = item.unavailable ? item.wantedQty ?? 1 : item.qtyNotice?.from ?? item.quantity;
  const missing = item.unavailable ? wanted : Math.max(1, wanted - item.quantity);
  const choose = (option: CartAlternative, keepOriginal: boolean) => {
    const { differences: _d, ...cartOption } = option;
    const result = swap(item.id, cartOption, keepOriginal ? missing : wanted, keepOriginal);
    const reducedNote = result.reduced ? ` Só há ${result.quantity} em estoque, a quantidade foi ajustada.` : "";
    toast.success(
      keepOriginal
        ? `Adicionado: ${result.quantity}× ${option.name}.${reducedNote}`
        : `Trocado: ${item.name} por ${option.name} (${result.quantity}×).${reducedNote}`,
    );
    onClose();
  };
  const options = query.data?.options ?? [];
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Opções com o mesmo nome</DialogTitle>
          <DialogDescription>
            No lugar de <strong>{item.name}</strong> ({item.collection} · #{item.number} · {item.finish} · {item.language} · {item.condition}).
            As opções podem ser de outra coleção, idioma, acabamento ou condição: confira o que muda antes de trocar.
          </DialogDescription>
        </DialogHeader>
        {query.isPending ? (
          <p className="py-6 text-center text-sm text-muted-foreground">Procurando opções…</p>
        ) : query.isError ? (
          <div className="py-4 text-center text-sm">
            <p className="text-destructive">Não conseguimos buscar as opções agora.</p>
            <button type="button" onClick={() => void query.refetch()} className={`${actionClass} mt-3`}>Tentar de novo</button>
          </div>
        ) : options.length === 0 ? (
          <div className="py-4 text-center text-sm">
            <p className="font-semibold">Nenhuma opção disponível agora</p>
            {onAlert && (
              <button type="button" onClick={onAlert} className={`${actionClass} mt-3`}>
                <Bell className="h-3.5 w-3.5" /> Avisar quando voltar
              </button>
            )}
          </div>
        ) : (
          <ul className="space-y-3">
            {options.map((o) => (
              <li key={o.id} className="rounded-lg border border-border p-3">
                <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-3">
                  <img
                    src={o.image}
                    alt={o.name}
                    loading="lazy"
                    className="h-20 w-14 rounded bg-secondary object-contain"
                    onError={(e) => { (e.currentTarget as HTMLImageElement).src = "https://placehold.co/80x112/eee/999?text=?"; }}
                  />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">{o.name}</p>
                    <p className="text-[11px] text-muted-foreground">{o.collection} · #{o.number}</p>
                    <p className="text-[11px] text-muted-foreground">{o.language} · {variantLabel(o.finish, o.ligaSubcategory)} · {o.condition}</p>
                    <p className="mt-1 text-sm">
                      <span className="font-bold tabular-nums">{money(o.unitPrice)}</span>{" "}
                      <span className="text-[11px] text-muted-foreground">· {o.maxStock} em estoque</span>
                    </p>
                    <div className="mt-1.5 flex flex-wrap gap-1">
                      {o.differences.length === 0 ? (
                        <span className="rounded-full border border-border px-2 py-0.5 text-[11px]">Mesmas características</span>
                      ) : o.differences.map((d) => (
                        <span key={d} className="rounded-full bg-brand-gold/30 px-2 py-0.5 text-[11px] font-semibold">{d}</span>
                      ))}
                    </div>
                  </div>
                </div>
                {o.maxStock < wanted && (
                  <p className="mt-2 text-[11px] font-semibold text-destructive">
                    Você pediu {wanted}; esta opção tem {o.maxStock}.
                  </p>
                )}
                <div className="mt-3 flex flex-wrap gap-2">
                  <button type="button" onClick={() => choose(o, false)} className={`${actionClass} bg-foreground text-background hover:bg-foreground/90`}>
                    Trocar por esta
                  </button>
                  <button type="button" onClick={() => choose(o, true)} className={actionClass}>
                    Adicionar sem remover a original
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </DialogContent>
    </Dialog>
  );
}
