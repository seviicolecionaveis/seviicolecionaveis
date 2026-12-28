ALTER TABLE public.quotes ADD COLUMN order_id uuid REFERENCES public.orders(id), ADD COLUMN terms_accepted_at timestamptz, ADD COLUMN terms_version text;
CREATE UNIQUE INDEX quotes_order_idx ON public.quotes(order_id) WHERE order_id IS NOT NULL;
CREATE FUNCTION public.quote_checkout(p_quote uuid,p_hash text,p_user uuid,p_ids uuid[],p_email text,p_name text,p_cpf text,p_terms text)
RETURNS uuid LANGUAGE plpgsql SET search_path=public AS $$
DECLARE q public.quotes; o public.orders; total integer;
BEGIN
 SELECT * INTO q FROM public.quotes WHERE id=p_quote FOR UPDATE;
 IF q.id IS NULL OR NOT EXISTS(SELECT 1 FROM public.quote_access_links WHERE quote_id=p_quote AND token_hash=p_hash) THEN RAISE EXCEPTION 'Link inválido.'; END IF;
 IF p_terms IS DISTINCT FROM '2026-12-28' OR p_user IS NULL THEN RAISE EXCEPTION 'Aceite os termos e entre na sua conta.'; END IF;
 IF q.order_id IS NOT NULL THEN
 SELECT * INTO o FROM public.orders WHERE id=q.order_id;
 IF o.user_id IS DISTINCT FROM p_user OR EXISTS(SELECT 1 FROM public.quote_items WHERE quote_id=p_quote AND selected IS DISTINCT FROM (id=ANY(p_ids))) THEN RAISE EXCEPTION 'Esta cotação já foi fechada com outra seleção ou conta.'; END IF;
 RETURN q.order_id;
 END IF;
 IF q.status<>'quoted' OR q.expires_at<=now() THEN RAISE EXCEPTION 'Cotação indisponível ou expirada.'; END IF;
 IF coalesce(cardinality(p_ids),0)<1 OR cardinality(p_ids)>10 OR (SELECT count(DISTINCT x) FROM unnest(p_ids) x)<>cardinality(p_ids)
 OR EXISTS(SELECT 1 FROM unnest(p_ids) x WHERE NOT EXISTS(SELECT 1 FROM public.quote_items WHERE quote_id=p_quote AND id=x AND NOT unavailable AND price_cents IS NOT NULL)) THEN RAISE EXCEPTION 'Selecione cartas disponíveis desta cotação.'; END IF;
 SELECT sum(price_cents)::integer INTO total FROM public.quote_items WHERE quote_id=p_quote AND id=ANY(p_ids);
 INSERT INTO public.orders(user_id,status,origin,shipping_method,shipping_cost_cents,subtotal_cents,total_cents,recipient_name,cpf,phone,email,cep,street,number,neighborhood,city,state,notes,payment_method,stock_decremented,stock_reservation_expires_at)
 VALUES(p_user,'pending','quote','to_define',0,total,total,p_name,p_cpf,q.customer_whatsapp,p_email,'','','','','','','Encomenda japonesa — Cotação #'||upper(left(q.id::text,8))||'. Compra nos fornecedores em até 24h após pagamento; chegada estimada em 60 a 90 dias corridos, sujeita a atrasos logísticos. Indisponibilidade será reembolsada na forma original. Termos aceitos em '||now()::text||'. Frete e recebimento a definir.','pix',true,q.expires_at) RETURNING * INTO o;
 INSERT INTO public.order_items(order_id,card_id,card_name,card_image,collection,card_number,finish,language,quantity,unit_price_cents)
 SELECT o.id,'custom:quote:'||id::text,card_name,image_url,set_name||' ('||set_id||')',card_number,finish::text,'Japonês',1,price_cents FROM public.quote_items WHERE quote_id=p_quote AND id=ANY(p_ids);
 UPDATE public.quote_items SET selected=id=ANY(p_ids) WHERE quote_id=p_quote;
 UPDATE public.quotes SET order_id=o.id,terms_accepted_at=now(),terms_version=p_terms,selected_at=now() WHERE id=p_quote;
 RETURN o.id;
END $$;
REVOKE ALL ON FUNCTION public.quote_checkout(uuid,text,uuid,uuid[],text,text,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.quote_checkout(uuid,text,uuid,uuid[],text,text,text,text) TO service_role;
CREATE FUNCTION public.quote_lock_selection() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
 IF OLD.selected IS DISTINCT FROM NEW.selected AND EXISTS(SELECT 1 FROM public.quotes WHERE id=NEW.quote_id AND order_id IS NOT NULL) THEN RAISE EXCEPTION 'A seleção já foi vinculada a um pedido.'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER quote_lock_selection BEFORE UPDATE ON public.quote_items FOR EACH ROW EXECUTE FUNCTION public.quote_lock_selection();
CREATE FUNCTION public.quote_on_paid_order() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF NEW.origin='quote' AND NEW.status='paid' AND OLD.status IS DISTINCT FROM NEW.status THEN UPDATE public.quotes SET status='paid' WHERE order_id=NEW.id; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER quote_on_paid_order AFTER UPDATE OF status ON public.orders FOR EACH ROW EXECUTE FUNCTION public.quote_on_paid_order();