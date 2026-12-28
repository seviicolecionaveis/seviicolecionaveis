CREATE TABLE public.japanese_card_names (
  set_id text NOT NULL,
  local_id text NOT NULL,
  name_ja text NOT NULL,
  name_en text NOT NULL,
  PRIMARY KEY (set_id, local_id)
);
GRANT ALL ON public.japanese_card_names TO service_role;
ALTER TABLE public.japanese_card_names ENABLE ROW LEVEL SECURITY;