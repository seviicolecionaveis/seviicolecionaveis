// Cotação de frete (Superfrete + Melhor Envio), usada pelo checkout do site
// (getShippingQuotes) e pela API do app (/api/public/app/shipping/quote).
export async function quoteShipping(destinationCep: string, itemsCount?: number) {
  const { getSuperfreteQuotes } = await import("@/lib/superfrete.server");
  const { getMelhorEnvioQuotes, getStoredTokens } = await import("@/lib/melhorenvio.server");
  // Cada carta ~5g; envelope vazio ~50g. Mínimo 300g (cabe em Mini Envios).
  const weightKg = Math.max(0.3, 0.05 + (itemsCount ?? 1) * 0.005);

  const meEnabled = !!(await getStoredTokens().catch(() => null));

  const [sfRes, meRes] = await Promise.allSettled([
    getSuperfreteQuotes({ destinationCep, weightKg }),
    meEnabled ? getMelhorEnvioQuotes({ destinationCep, weightKg }) : Promise.resolve([]),
  ]);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- formatos de Superfrete e Melhor Envio
  const quotes: Array<any> = [];
  let error: string | null = null;

  if (sfRes.status === "fulfilled") {
    quotes.push(...sfRes.value);
  } else {
    console.error("[getShippingQuotes] Superfrete erro:", sfRes.reason?.message);
    error = sfRes.reason?.message ?? "Falha Superfrete.";
  }
  if (meRes.status === "fulfilled") {
    quotes.push(...meRes.value);
  } else {
    console.error("[getShippingQuotes] MelhorEnvio erro:", meRes.reason?.message);
    // Não bloqueia: só loga. Se Superfrete deu certo, mantemos sem erro.
    if (!quotes.length) error = meRes.reason?.message ?? error ?? "Falha Melhor Envio.";
  }

  quotes.sort((a, b) => a.priceCents - b.priceCents);
  return { quotes, error };
}
