CREATE TABLE public.card_scanner_batches (
 id uuid PRIMARY KEY,
 user_id uuid NOT NULL,
 payload jsonb NOT NULL,
 result jsonb NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.card_scanner_batches TO authenticated;
GRANT ALL ON public.card_scanner_batches TO service_role;
ALTER TABLE public.card_scanner_batches ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admin reads own scanner batches" ON public.card_scanner_batches FOR SELECT TO authenticated
 USING (user_id = (select auth.uid()) AND (select public.has_role((select auth.uid()), 'admin')));
CREATE INDEX card_scanner_batches_user_created_idx ON public.card_scanner_batches(user_id, created_at DESC);
CREATE OR REPLACE FUNCTION public.confirm_card_scanner_batch(p_id uuid, p_rows jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $fn$
DECLARE
 actor uuid := auth.uid(); saved public.card_scanner_batches; it jsonb; source public.cards;
 cid uuid; qty integer; price integer; lang public.card_language; fin public.card_finish; cond public.card_condition;
 nm text; num text; col text; cat public.card_category; img text; sub text;
 units integer := 0; created integer := 0; result jsonb;
BEGIN
 IF actor IS NULL OR NOT public.has_role(actor, 'admin') THEN RAISE EXCEPTION 'Acesso restrito a administradores.'; END IF;
 IF p_id IS NULL OR jsonb_typeof(p_rows) IS DISTINCT FROM 'array' OR jsonb_array_length(p_rows) NOT BETWEEN 1 AND 500 THEN
  RAISE EXCEPTION 'Lote inválido: use de 1 a 500 linhas.';
 END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('card-scanner-confirm', 0));
 SELECT * INTO saved FROM public.card_scanner_batches WHERE id = p_id;
 IF FOUND THEN
  IF saved.user_id <> actor OR saved.payload <> p_rows THEN RAISE EXCEPTION 'Confirmação já utilizada com outro lote.'; END IF;
  RETURN saved.result;
 END IF;
 PERFORM set_config('app.stock_change_reason', 'Scanner de cartas — lote ' || p_id::text, true);
 FOR it IN SELECT value FROM jsonb_array_elements(p_rows) ORDER BY value->>'sourceId', value->>'name', value->>'number' LOOP
  qty := (it->>'quantity')::integer;
  lang := (it->'defaults'->>'language')::public.card_language;
  fin := (it->'defaults'->>'finish')::public.card_finish;
  cond := (it->'defaults'->>'condition')::public.card_condition;
  price := (it->'defaults'->>'price')::integer;
  IF qty IS NULL OR qty NOT BETWEEN 1 AND 10000 OR lang IS NULL OR lang NOT IN ('Português','Inglês','Japonês')
   OR fin IS NULL OR fin NOT IN ('Normal','Foil','Reverse Foil','Promo') OR cond IS NULL OR cond NOT IN ('NM','SP','MP','HP')
   OR (price IS NOT NULL AND price NOT BETWEEN 0 AND 100000000) THEN RAISE EXCEPTION 'Quantidade ou atributos inválidos.'; END IF;
  source := NULL;
  IF NULLIF(it->>'sourceId', '') IS NOT NULL THEN
   SELECT * INTO source FROM public.cards WHERE id = (it->>'sourceId')::uuid FOR UPDATE;
   IF NOT FOUND THEN RAISE EXCEPTION 'Uma carta do lote não existe mais. Revise a seleção.'; END IF;
   nm := source.name; num := source.card_number; col := source.collection; cat := source.category; img := source.image; sub := source.liga_subcategory;
  ELSE
   nm := btrim(it->>'name'); num := btrim(it->>'number'); col := btrim(it->>'collection');
   cat := (it->>'category')::public.card_category; img := COALESCE(it->>'image', ''); sub := NULL;
   IF nm IS NULL OR length(nm) NOT BETWEEN 1 AND 200 OR num IS NULL OR length(num) NOT BETWEEN 1 AND 40
    OR col IS NULL OR length(col) NOT BETWEEN 1 AND 200 OR cat IS NULL OR length(img) > 1000
    OR (img <> '' AND img NOT LIKE 'https://%') THEN RAISE EXCEPTION 'Revise nome, número, coleção e imagem do novo cadastro.'; END IF;
  END IF;
  SELECT id INTO cid FROM public.cards WHERE name = nm AND collection = col AND card_number = num
   AND language = lang AND finish = fin AND condition = cond AND COALESCE(liga_subcategory, '') = COALESCE(sub, '') FOR UPDATE;
  IF FOUND THEN
   UPDATE public.cards SET stock = stock + qty, base_price_cents = COALESCE(price, base_price_cents) WHERE id = cid;
  ELSE
   INSERT INTO public.cards(name, card_number, collection, language, finish, condition, stock, base_price_cents, image,
    category, created_by, trainer_subcategory, pokemon_type, illustrator_id, liga_subcategory)
   VALUES (nm, num, col, lang, fin, cond, qty, COALESCE(price, source.base_price_cents), img,
    cat, actor, source.trainer_subcategory, source.pokemon_type, source.illustrator_id, sub)
   ON CONFLICT (name, collection, card_number, finish, language, condition, (COALESCE(liga_subcategory, '')))
   DO UPDATE SET stock = cards.stock + EXCLUDED.stock, base_price_cents = COALESCE(price, cards.base_price_cents)
   RETURNING id INTO cid;
   created := created + 1;
  END IF;
  units := units + qty;
 END LOOP;
 PERFORM set_config('app.stock_change_reason', '', true);
 result := jsonb_build_object('units', units, 'created', created, 'lines', jsonb_array_length(p_rows));
 INSERT INTO public.card_scanner_batches(id, user_id, payload, result) VALUES(p_id, actor, p_rows, result);
 RETURN result;
END;
$fn$;
REVOKE ALL ON FUNCTION public.confirm_card_scanner_batch(uuid,jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.confirm_card_scanner_batch(uuid,jsonb) TO authenticated;
