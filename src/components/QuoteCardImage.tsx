import { useEffect, useRef, useState } from "react";
import { cardImageCandidates } from "@/lib/japanese-quotes";

/** Imagem de carta japonesa com tentativas em cascata e cartão substituto quando nenhuma fonte responde. */
export function QuoteCardImage({
  src,
  name,
  setId,
  number,
  quality = "low",
}: {
  src: string | null;
  name: string;
  setId?: string;
  number?: string;
  quality?: "high" | "low";
}) {
  const candidates = cardImageCandidates({ src, setId, number, quality });
  const [attempt, setAttempt] = useState(0);
  const current = candidates[attempt];
  const img = useRef<HTMLImageElement>(null);
  // Uma falha ocorrida antes de a página ficar interativa não dispara onError: confere ao montar.
  useEffect(() => {
    const el = img.current;
    if (el && el.complete && el.naturalWidth === 0) setAttempt((n) => n + 1);
  }, [current]);
  return (
    <div className="aspect-[5/7] w-full overflow-hidden rounded-lg bg-secondary [container-type:inline-size]">
      {current ? (
        <img
          ref={img}
          key={current}
          src={current}
          alt={name}
          width={250}
          height={350}
          loading="lazy"
          referrerPolicy="no-referrer"
          className="h-full w-full object-contain"
          onError={() => setAttempt((n) => n + 1)}
        />
      ) : (
        <div
          role="img"
          aria-label={`${name} — imagem indisponível`}
          className="flex h-full flex-col justify-between rounded-lg border-2 border-primary/40 bg-linear-to-br from-primary/15 via-card to-secondary p-[8cqw] text-center"
        >
          <div className="flex items-center justify-between gap-1 text-[max(8px,7cqw)] font-bold uppercase tracking-wide text-primary">
            <span className="truncate">{setId ?? "JP"}</span>
            {number && <span className="shrink-0">#{number}</span>}
          </div>
          <p className="line-clamp-4 break-words text-[max(9px,9cqw)] font-bold leading-tight text-foreground">
            {name}
          </p>
          <p className="truncate text-[max(7px,5.5cqw)] font-semibold uppercase tracking-widest text-muted-foreground">
            Sevii · Sem imagem
          </p>
        </div>
      )}
    </div>
  );
}
