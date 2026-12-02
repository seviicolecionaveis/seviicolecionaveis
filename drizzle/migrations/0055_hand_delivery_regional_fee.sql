-- Taxa da Entrega em mãos pelo endereço (espelha src/lib/hand-delivery.ts): 1500 Aracaju, 2500 Barra dos Coqueiros e Marcos Freire 1/2 (Socorro), NULL fora da área.
CREATE OR REPLACE FUNCTION public.hand_delivery_fee_cents(p jsonb)
 RETURNS integer LANGUAGE plpgsql IMMUTABLE SET search_path TO 'public'
AS $f$
DECLARE city text; st text; cep text; nb text;
BEGIN
  city:=regexp_replace(lower(translate(coalesce(p->>'city',''),'áàâãäéêèíìóôõòúùüçÁÀÂÃÄÉÊÈÍÌÓÔÕÒÚÙÜÇ','aaaaaeeeiioooouuucaaaaaeeeiioooouuuc')),'\s+',' ','g');
  city:=btrim(city);
  city:=regexp_replace(city,'^n\.? ?s(ra)?\.? ','nossa senhora ');
  st:=lower(btrim(coalesce(p->>'state','')));
  IF st NOT IN ('se','sergipe') THEN RETURN NULL; END IF;
  cep:=regexp_replace(coalesce(p->>'cep',''),'\D','','g');
  IF city='aracaju' THEN
    IF length(cep)=8 AND cep !~ '^490' THEN RETURN NULL; END IF;
    RETURN 1500;
  END IF;
  IF city='barra dos coqueiros' THEN RETURN 2500; END IF;
  IF city IN ('nossa senhora do socorro','socorro') THEN
    nb:=btrim(regexp_replace(lower(translate(coalesce(p->>'neighborhood',''),'áàâãäéêèíìóôõòúùüçÁÀÂÃÄÉÊÈÍÌÓÔÕÒÚÙÜÇ','aaaaaeeeiioooouuucaaaaaeeeiioooouuuc')),'\s+',' ','g'));
    nb:=regexp_replace(nb,'^(conjunto|conj\.?|cj\.?) ','');
    IF nb ~ '^marcos freire (1|2|i|ii)$' THEN RETURN 2500; END IF;
  END IF;
  RETURN NULL;
END $f$;
REVOKE ALL ON FUNCTION public.hand_delivery_fee_cents(jsonb) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.hand_delivery_fee_cents(jsonb) TO authenticated, service_role;

-- Preserve existing authorization, locks, idempotency and grants; replace only address/fee rules.
DO $migration$
DECLARE def text;
BEGIN
  def:=pg_get_functiondef('public.fulfillment_apply(uuid[],jsonb,text,uuid,uuid,boolean)'::regprocedure);
  IF strpos(def,$old$ IF mode='delivery' AND (coalesce(lower(trim(p_data->>'city')),'')<>'aracaju' OR coalesce(upper(trim(p_data->>'state')),'') NOT IN ('SE','SERGIPE') OR (regexp_replace(coalesce(p_data->>'cep',''),'\D','','g')<>'' AND regexp_replace(p_data->>'cep','\D','','g') !~ '^490[0-9]{5}$')) THEN RAISE EXCEPTION 'Entrega em mãos somente Aracaju/SE'; END IF;$old$)=0 THEN RAISE EXCEPTION 'Unexpected function definition: public.fulfillment_apply(uuid[],jsonb,text,uuid,uuid,boolean) replacement 0'; END IF;
  def:=replace(def,$old$ IF mode='delivery' AND (coalesce(lower(trim(p_data->>'city')),'')<>'aracaju' OR coalesce(upper(trim(p_data->>'state')),'') NOT IN ('SE','SERGIPE') OR (regexp_replace(coalesce(p_data->>'cep',''),'\D','','g')<>'' AND regexp_replace(p_data->>'cep','\D','','g') !~ '^490[0-9]{5}$')) THEN RAISE EXCEPTION 'Entrega em mãos somente Aracaju/SE'; END IF;$old$,$new$ IF mode='delivery' AND public.hand_delivery_fee_cents(p_data) IS NULL THEN RAISE EXCEPTION 'Endereço fora da área de entrega'; END IF;$new$);
  IF strpos(def,$old$ IF mode='delivery' AND coalesce((p_data->>'group_shipping_cents')::integer,0)<>1500 THEN RAISE EXCEPTION 'Taxa de entrega deve ser R$15'; END IF;$old$)=0 THEN RAISE EXCEPTION 'Unexpected function definition: public.fulfillment_apply(uuid[],jsonb,text,uuid,uuid,boolean) replacement 1'; END IF;
  def:=replace(def,$old$ IF mode='delivery' AND coalesce((p_data->>'group_shipping_cents')::integer,0)<>1500 THEN RAISE EXCEPTION 'Taxa de entrega deve ser R$15'; END IF;$old$,$new$ IF mode='delivery' AND coalesce((p_data->>'group_shipping_cents')::integer,0) IS DISTINCT FROM public.hand_delivery_fee_cents(p_data) THEN RAISE EXCEPTION 'Taxa de entrega inválida para o endereço'; END IF;$new$);
  EXECUTE def;
  def:=pg_get_functiondef('public.fulfillment_create_service(uuid[],jsonb,text)'::regprocedure);
  IF strpos(def,$old$CASE WHEN s.method='app' THEN 1500 ELSE s.shipping_cost_cents END$old$)=0 THEN RAISE EXCEPTION 'Unexpected function definition: public.fulfillment_create_service(uuid[],jsonb,text) replacement 0'; END IF;
  def:=replace(def,$old$CASE WHEN s.method='app' THEN 1500 ELSE s.shipping_cost_cents END$old$,$new$CASE WHEN s.method='app' THEN public.hand_delivery_fee_cents(to_jsonb(s)) ELSE s.shipping_cost_cents END$new$);
  EXECUTE def;
  def:=pg_get_functiondef('public.hub_pix_group_snapshot(uuid)'::regprocedure);
  IF strpos(def,$old$    OR (d->>'group_shipping_cents')::integer IS DISTINCT FROM 1500
    OR lower(btrim(d->>'city')) IS DISTINCT FROM 'aracaju'
    OR coalesce(upper(btrim(d->>'state')),'') NOT IN ('SE','SERGIPE')
    OR coalesce(regexp_replace(d->>'cep','\D','','g'),'') !~ '^490[0-9]{5}$'$old$)=0 THEN RAISE EXCEPTION 'Unexpected function definition: public.hub_pix_group_snapshot(uuid) replacement 0'; END IF;
  def:=replace(def,$old$    OR (d->>'group_shipping_cents')::integer IS DISTINCT FROM 1500
    OR lower(btrim(d->>'city')) IS DISTINCT FROM 'aracaju'
    OR coalesce(upper(btrim(d->>'state')),'') NOT IN ('SE','SERGIPE')
    OR coalesce(regexp_replace(d->>'cep','\D','','g'),'') !~ '^490[0-9]{5}$'$old$,$new$    OR public.hand_delivery_fee_cents(d) IS NULL
    OR (d->>'group_shipping_cents')::integer IS DISTINCT FROM public.hand_delivery_fee_cents(d)$new$);
  EXECUTE def;
  def:=pg_get_functiondef('public.hub_prepare_group_pix(uuid)'::regprocedure);
  IF strpos(def,$old$VALUES(p_group,1500,'hub-pix-'$old$)=0 THEN RAISE EXCEPTION 'Unexpected function definition: public.hub_prepare_group_pix(uuid) replacement 0'; END IF;
  def:=replace(def,$old$VALUES(p_group,1500,'hub-pix-'$old$,$new$VALUES(p_group,(snapshot->'fulfillment'->>'group_shipping_cents')::integer,'hub-pix-'$new$);
  IF strpos(def,$old$'amount_cents',1500,$old$)=0 THEN RAISE EXCEPTION 'Unexpected function definition: public.hub_prepare_group_pix(uuid) replacement 1'; END IF;
  def:=replace(def,$old$'amount_cents',1500,$old$,$new$'amount_cents',payment.amount_cents,$new$);
  EXECUTE def;
END $migration$;
