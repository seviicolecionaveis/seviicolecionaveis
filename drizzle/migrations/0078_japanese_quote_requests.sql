CREATE TABLE public.quotes (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 created_at timestamptz NOT NULL DEFAULT now(),
 customer_name text NOT NULL,
 customer_whatsapp text NOT NULL,
 status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','quoted','paid')),
 sent_at timestamptz,
 expires_at timestamptz,
 priced_by uuid,
 selected_at timestamptz
);
CREATE TABLE public.quote_items (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 quote_id uuid NOT NULL REFERENCES public.quotes(id) ON DELETE CASCADE,
 card_id text NOT NULL,
 card_name text NOT NULL,
 set_id text NOT NULL,
 set_name text NOT NULL,
 card_number text NOT NULL,
 image_url text,
 finish public.card_finish NOT NULL,
 category public.card_category,
 price_cents integer CHECK(price_cents > 0),
 unavailable boolean NOT NULL DEFAULT false,
 selected boolean NOT NULL DEFAULT false,
 UNIQUE(quote_id,card_id,finish)
);
CREATE TABLE public.quote_access_links (
 token_hash text PRIMARY KEY,
 quote_id uuid NOT NULL REFERENCES public.quotes(id) ON DELETE CASCADE,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX quotes_created_idx ON public.quotes(created_at DESC,id DESC);
CREATE INDEX quotes_status_created_idx ON public.quotes(status,created_at DESC,id DESC);
CREATE INDEX quote_items_quote_idx ON public.quote_items(quote_id);
CREATE INDEX quote_access_quote_idx ON public.quote_access_links(quote_id);
GRANT SELECT ON public.quotes,public.quote_items TO authenticated;
GRANT ALL ON public.quotes,public.quote_items,public.quote_access_links TO service_role;
ALTER TABLE public.quotes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quote_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quote_access_links ENABLE ROW LEVEL SECURITY;
CREATE POLICY quotes_admin_read ON public.quotes FOR SELECT TO authenticated USING ((select public.has_role((select auth.uid()),'admin')));
CREATE POLICY quote_items_admin_read ON public.quote_items FOR SELECT TO authenticated USING ((select public.has_role((select auth.uid()),'admin')));
CREATE FUNCTION public.quote_create(p_name text,p_whatsapp text,p_hash text,p_items jsonb)
RETURNS uuid LANGUAGE plpgsql SET search_path=public AS $$
DECLARE q uuid; n integer;
BEGIN
 n:=jsonb_array_length(p_items);
 IF n<1 OR n>10 THEN RAISE EXCEPTION 'Selecione entre 1 e 10 cartas.'; END IF;
 INSERT INTO public.quotes(customer_name,customer_whatsapp) VALUES(p_name,p_whatsapp) RETURNING id INTO q;
 INSERT INTO public.quote_items(quote_id,card_id,card_name,set_id,set_name,card_number,image_url,finish,category)
 SELECT q,x.card_id,x.card_name,x.set_id,x.set_name,x.card_number,x.image_url,x.finish::public.card_finish,x.category::public.card_category
 FROM jsonb_to_recordset(p_items) AS x(card_id text,card_name text,set_id text,set_name text,card_number text,image_url text,finish text,category text);
 INSERT INTO public.quote_access_links(token_hash,quote_id) VALUES(p_hash,q);
 INSERT INTO public.admin_notifications(kind,title,target_type,target_id,target_code,customer_name,dedupe_key)
 VALUES('quote','Nova solicitação de cotação','quote',q,upper(left(q::text,8)),p_name,'quote:'||q::text);
 RETURN q;
END $$;
CREATE FUNCTION public.quote_price(p_quote uuid,p_actor uuid,p_items jsonb,p_send boolean)
RETURNS void LANGUAGE plpgsql SET search_path=public AS $$
DECLARE q public.quotes; n integer;
BEGIN
 IF NOT public.has_role(p_actor,'admin') THEN RAISE EXCEPTION 'Acesso negado.'; END IF;
 SELECT * INTO q FROM public.quotes WHERE id=p_quote FOR UPDATE;
 IF q.id IS NULL THEN RAISE EXCEPTION 'Cotação não encontrada.'; END IF;
 IF q.status<>'pending' THEN RAISE EXCEPTION 'Uma cotação enviada não pode ser alterada.'; END IF;
 SELECT count(*) INTO n FROM public.quote_items WHERE quote_id=p_quote;
 IF jsonb_array_length(p_items)<>n OR (SELECT count(DISTINCT x.id) FROM jsonb_to_recordset(p_items) AS x(id uuid))<>n
 OR EXISTS(SELECT 1 FROM jsonb_to_recordset(p_items) AS x(id uuid) WHERE NOT EXISTS(SELECT 1 FROM public.quote_items i WHERE i.quote_id=p_quote AND i.id=x.id)) THEN RAISE EXCEPTION 'Revise todas as cartas.'; END IF;
 UPDATE public.quote_items i SET price_cents=CASE WHEN x.unavailable THEN NULL ELSE x.price_cents END,unavailable=x.unavailable
 FROM jsonb_to_recordset(p_items) AS x(id uuid,price_cents integer,unavailable boolean)
 WHERE i.quote_id=p_quote AND i.id=x.id;
 IF p_send AND EXISTS(SELECT 1 FROM public.quote_items WHERE quote_id=p_quote AND NOT unavailable AND price_cents IS NULL) THEN RAISE EXCEPTION 'Preencha o preço ou marque indisponível.'; END IF;
 UPDATE public.quotes SET priced_by=p_actor,sent_at=CASE WHEN p_send THEN now() ELSE NULL END,expires_at=CASE WHEN p_send THEN now()+interval '24 hours' ELSE NULL END,status=CASE WHEN p_send THEN 'quoted' ELSE 'pending' END WHERE id=p_quote;
END $$;
CREATE FUNCTION public.quote_select(p_quote uuid,p_hash text,p_ids uuid[])
RETURNS void LANGUAGE plpgsql SET search_path=public AS $$
DECLARE q public.quotes;
BEGIN
 SELECT * INTO q FROM public.quotes WHERE id=p_quote FOR UPDATE;
 IF q.id IS NULL OR NOT EXISTS(SELECT 1 FROM public.quote_access_links WHERE quote_id=p_quote AND token_hash=p_hash) THEN RAISE EXCEPTION 'Link inválido.'; END IF;
 IF q.status<>'quoted' OR q.expires_at<=now() THEN RAISE EXCEPTION 'Cotação indisponível ou expirada.'; END IF;
 IF coalesce(cardinality(p_ids),0)<1 OR cardinality(p_ids)>10 OR (SELECT count(DISTINCT x) FROM unnest(p_ids) x)<>cardinality(p_ids)
 OR EXISTS(SELECT 1 FROM unnest(p_ids) x WHERE NOT EXISTS(SELECT 1 FROM public.quote_items WHERE quote_id=p_quote AND id=x AND NOT unavailable AND price_cents IS NOT NULL)) THEN RAISE EXCEPTION 'Selecione cartas disponíveis desta cotação.'; END IF;
 UPDATE public.quote_items SET selected=id=ANY(p_ids) WHERE quote_id=p_quote;
 UPDATE public.quotes SET selected_at=now() WHERE id=p_quote;
END $$;
REVOKE ALL ON FUNCTION public.quote_create(text,text,text,jsonb),public.quote_price(uuid,uuid,jsonb,boolean),public.quote_select(uuid,text,uuid[]) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.quote_create(text,text,text,jsonb),public.quote_price(uuid,uuid,jsonb,boolean),public.quote_select(uuid,text,uuid[]) TO service_role;