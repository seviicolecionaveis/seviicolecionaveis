# Cart inventory

- Cart revalidation resolves cards by name/collection/number/finish/language/condition like payment; cart IDs are catalog keys, not row UUIDs. Use cart-stock.ts for outcomes and cart-alternatives.ts for suggestions. Service-only card_reserve_order and product_reserve_order (panels, sealed, videogames) lock stock before payment to prevent last-unit races; release product_stock_reservations wherever stock_reservations are released.
- Liga cards may share every catalog field and differ only by liga_subcategory; cart lines carry ligaSubcategory and cart revalidation and payment both choose the row through pickCardVariant (card-variant.ts), so they can never disagree on price.

# Admin order lists

- Screens that list many orders select ORDER_LIST_COLUMNS (order-list-columns.ts) instead of `*`, because the Pix QR image outweighs the rest of the row; add new orders columns a list needs to that constant.

# Japanese quotations

- Quotes use dedicated requests/items/capabilities and service-only atomic operations; admin functions recheck the caller's live role. Public link reads require a hashed capability and never expose all quotes.
- Atomic quote checkout locks the quotation, checks expiry/terms/selected items, and creates one existing order with custom item IDs and stock_decremented=true; existing payments check quote terms and expiry. A selected quote is not paid until the existing order is confirmed paid.

# Card scanner

- Scanner number OCR runs only in the browser (src/lib/scanner-ocr.ts, tesseract.js via dynamic import, two agreeing passes); resolveScannerCard matches the printed number in cards without AI and scanCard is the fallback decided by scannerNeedsAi, so AI credits are spent only on unresolved cards.
