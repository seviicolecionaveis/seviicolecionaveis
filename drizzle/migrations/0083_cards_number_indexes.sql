CREATE INDEX IF NOT EXISTS cards_card_number_idx ON public.cards (card_number text_pattern_ops);
CREATE INDEX IF NOT EXISTS cards_collection_card_number_idx ON public.cards (collection, card_number);