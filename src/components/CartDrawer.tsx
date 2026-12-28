import { variantLabel } from "@/lib/card-variant";
import { ShoppingBag, X, Minus, Plus, Trash2 } from "lucide-react";
import { useMemo } from "react";
import { useCart, useCartWatch } from "@/hooks/useCart";
import { CartChangesBanner, CartItemNotice, UnavailableCartItems } from "@/components/cart/CartNotices";
import { Link } from "@tanstack/react-router";
import { useCardMetaMap } from "@/hooks/useCardMetaMap";
import { sortByCardGroup } from "@/lib/sortCards";

interface Props {
  open: boolean;
  onClose: () => void;
}

export function CartDrawer({ open, onClose }: Props) {
  const { items, unavailableItems, remove, setQty, subtotal } = useCart();
  useCartWatch(open);
  const metaMap = useCardMetaMap(items.map((i) => i.cardId));
  const sortedItems = useMemo(
    () =>
      sortByCardGroup(items, (i) => {
        const m = metaMap.get(i.cardId);
        return {
          category: m?.category ?? null,
          pokemonType: m?.pokemonType ?? null,
          trainerSubcategory: m?.trainerSubcategory ?? null,
          name: i.name,
        };
      }),
    [items, metaMap],
  );

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50">
      <div className="absolute inset-0 bg-foreground/40" onClick={onClose} />
      <div className="absolute right-0 top-0 h-full w-full sm:w-[420px] bg-background shadow-2xl flex flex-col">
        <div className="flex items-center justify-between px-5 py-4 border-b border-border">
          <h3 className="text-sm font-bold uppercase tracking-widest flex items-center gap-2">
            <ShoppingBag className="h-4 w-4" /> Carrinho ({items.length})
          </h3>
          <button onClick={onClose} className="rounded-full p-1 hover:bg-secondary" aria-label="Fechar">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4">
          <CartChangesBanner className="mb-4" />
          {items.length === 0 ? (
            <div className={`text-center text-sm text-muted-foreground ${unavailableItems.length > 0 ? "py-6" : "py-16"}`}>
              {unavailableItems.length > 0 ? "Nenhum item disponível no carrinho." : "Seu carrinho está vazio."}
              <Link to="/" onClick={onClose} className="mt-3 block min-h-10 font-semibold underline">Voltar ao catálogo</Link>
            </div>
          ) : (
            <ul className="space-y-4">
              {sortedItems.map((i) => (
                <li key={i.id} className="flex gap-3 border-b border-border pb-4">
                  <img
                    src={i.image || "https://placehold.co/80x112/eee/999?text=?"}
                    alt={i.name}
                    className="h-20 w-14 object-contain rounded bg-secondary"
                    onError={(e) => {
                      (e.currentTarget as HTMLImageElement).src =
                        `https://placehold.co/80x112/eee/999?text=?`;
                    }}
                  />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold truncate">{i.name}</p>
                    <p className="text-[10px] text-muted-foreground uppercase tracking-wider">
                      {i.collection} • #{i.number}
                    </p>
                    <p className="text-[10px] text-muted-foreground">
                      {variantLabel(i.finish, i.ligaSubcategory)} · {i.language} · <span className="font-bold">{i.condition}</span>
                    </p>
                    <div className="mt-2 flex items-center justify-between">
                      <div className="flex items-center gap-1 border border-border rounded-full">
                        <button
                          onClick={() => setQty(i.id, i.quantity - 1)}
                          className="grid h-10 w-10 place-items-center hover:bg-secondary rounded-full"
                        >
                          <Minus className="h-3 w-3" />
                        </button>
                        <span className="text-xs w-6 text-center tabular-nums">{i.quantity}</span>
                        <button
                          onClick={() => setQty(i.id, i.quantity + 1)}
                          disabled={i.quantity >= i.maxStock}
                          className="grid h-10 w-10 place-items-center hover:bg-secondary rounded-full disabled:opacity-30"
                        >
                          <Plus className="h-3 w-3" />
                        </button>
                      </div>
                      <span className="text-sm font-bold tabular-nums">
                        R$ {(i.unitPrice * i.quantity).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
                      </span>
                    </div>
                    <CartItemNotice item={i} />
                  </div>
                  <button
                    onClick={() => remove(i.id)}
                    className="text-muted-foreground hover:text-foreground self-start"
                    aria-label="Remover"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </li>
              ))}
            </ul>
          )}
          <UnavailableCartItems className="mt-6" />
        </div>

        {items.length > 0 && (
          <div className="border-t border-border px-5 py-4 space-y-3">
            <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">Subtotal</span>
              <span className="font-bold tabular-nums">
                R$ {subtotal.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
              </span>
            </div>
            <p className="text-[10px] text-muted-foreground">Frete calculado no checkout.</p>
            <Link
              to="/checkout"
              onClick={onClose}
              className="block w-full text-center rounded-full bg-foreground py-3 text-sm font-semibold text-background hover:bg-foreground/90"
            >
              Finalizar compra
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
