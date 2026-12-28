# Cart inventory

- Cart revalidation resolves cards by name/collection/number/finish/language/condition like payment; cart IDs are catalog keys, not row UUIDs. Use cart-stock.ts for outcomes and cart-alternatives.ts for suggestions. Service-only card_reserve_order and product_reserve_order (panels, sealed, videogames) lock stock before payment to prevent last-unit races; release product_stock_reservations wherever stock_reservations are released.
- Liga cards may share every catalog field and differ only by liga_subcategory; cart lines carry ligaSubcategory and cart revalidation and payment both choose the row through pickCardVariant (card-variant.ts), so they can never disagree on price.

# Admin order lists

- Screens that list many orders select ORDER_LIST_COLUMNS (order-list-columns.ts) instead of `*`, because the Pix QR image outweighs the rest of the row; add new orders columns a list needs to that constant.
