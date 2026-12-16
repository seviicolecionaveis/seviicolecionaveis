# Cart inventory

- Cart revalidation resolves cards by name/collection/number/finish/language/condition like payment; cart IDs are catalog keys, not row UUIDs. Use cart-stock.ts for outcomes and cart-alternatives.ts for suggestions. Service-only card_reserve_order locks cards before payment to prevent last-unit races.
