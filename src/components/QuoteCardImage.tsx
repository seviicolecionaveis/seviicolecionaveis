import { useState } from "react";
import { ImageOff } from "lucide-react";
export function QuoteCardImage({ src, name }: { src: string | null; name: string }) {
  const [failed, setFailed] = useState(false);
  return (
    <div className="aspect-[5/7] w-full rounded-lg bg-secondary overflow-hidden">
      {src && !failed ? (
        <img
          src={src}
          alt={name}
          width={250}
          height={350}
          loading="lazy"
          className="h-full w-full object-contain"
          onError={() => setFailed(true)}
        />
      ) : (
        <div className="flex h-full flex-col items-center justify-center gap-2 p-3 text-center text-muted-foreground">
          <ImageOff className="size-7" />
          <span className="text-xs">Imagem não disponível na TCGdex</span>
        </div>
      )}
    </div>
  );
}
