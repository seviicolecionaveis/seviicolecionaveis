/** A rejected/expired payment attempt must not cancel a quote while its quote is valid. */
export function keepQuoteOrderOpen(
  origin: string | null | undefined,
  quote: { status: string; expires_at: string | null } | null,
  now = Date.now(),
) {
  return (
    origin === "quote" &&
    quote?.status === "quoted" &&
    !!quote.expires_at &&
    Date.parse(quote.expires_at) > now
  );
}
