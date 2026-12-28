import { Globe, Smartphone } from "lucide-react";

/** Selo de onde o pedido foi feito: no site ou no app Sevii. Leilão e manual têm selos próprios. */
export function OrderOriginBadge({ origin }: { origin: string | null | undefined }) {
  const o = origin ?? "site";
  if (o === "quote") return <span className="inline-flex rounded bg-secondary px-1.5 py-0.5 text-[10px] font-bold uppercase" title="Cartas japonesas sob encomenda">Encomenda</span>;
  if (o === "app") {
    return (
      <span
        className="inline-flex items-center gap-1 rounded bg-violet-600 px-1.5 py-0.5 text-[10px] font-bold uppercase text-white"
        title="Pedido feito pelo app"
      >
        <Smartphone className="h-3 w-3" /> App
      </span>
    );
  }
  if (o === "site") {
    return (
      <span
        className="inline-flex items-center gap-1 rounded bg-sky-600/15 px-1.5 py-0.5 text-[10px] font-bold uppercase text-sky-700 dark:text-sky-300"
        title="Pedido feito pelo site"
      >
        <Globe className="h-3 w-3" /> Site
      </span>
    );
  }
  return null;
}
