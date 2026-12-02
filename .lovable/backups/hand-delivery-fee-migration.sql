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
    IF nb ~ '^marcos freire( (1|2|i|ii))?$' THEN RETURN 2500; END IF;
  END IF;
  RETURN NULL;
END $f$;
REVOKE ALL ON FUNCTION public.hand_delivery_fee_cents(jsonb) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.hand_delivery_fee_cents(jsonb) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.fulfillment_apply(p_ids uuid[], p_data jsonb, p_key text, p_service uuid DEFAULT NULL::uuid, p_existing uuid DEFAULT NULL::uuid, p_historical boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE uid uuid; gid uuid; gcode bigint; old_groups uuid[]; old_group uuid; o record; mode text; at_time timestamptz; local_at timestamp; prev jsonb; safe jsonb; ev record; day_start time; day_end time;
BEGIN
 IF coalesce(array_length(p_ids,1),0)=0 OR array_length(p_ids,1)>500 OR length(coalesce(p_key,''))<8 THEN RAISE EXCEPTION 'Seleção inválida'; END IF;
 IF coalesce(auth.role(),'')<>'service_role' THEN RAISE EXCEPTION 'Acesso negado'; END IF;
 SELECT user_id INTO uid FROM orders WHERE id=p_ids[1];
 IF uid IS NULL THEN RAISE EXCEPTION 'Pedido não encontrado'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(uid::text,6913));
 IF (SELECT count(*) FROM orders WHERE id=ANY(p_ids) AND user_id=uid)<>(SELECT count(DISTINCT x) FROM unnest(p_ids) x) THEN RAISE EXCEPTION 'Pedidos não pertencem ao mesmo cliente'; END IF;
 SELECT fulfillment_group_id,fulfillment_group_code INTO gid,gcode FROM orders WHERE fulfillment_operation_key=p_key LIMIT 1;
 IF gid IS NOT NULL THEN
 IF EXISTS(SELECT 1 FROM orders WHERE fulfillment_operation_key=p_key AND (NOT id=ANY(p_ids) OR fulfillment_data->>'shipping_method' IS DISTINCT FROM p_data->>'shipping_method' OR fulfillment_data->>'scheduled_at' IS DISTINCT FROM p_data->>'scheduled_at')) OR EXISTS(SELECT 1 FROM orders WHERE id=ANY(p_ids) AND fulfillment_operation_key IS DISTINCT FROM p_key) THEN RAISE EXCEPTION 'A confirmação já foi usada para outra escolha'; END IF;
 RETURN jsonb_build_object('group_id',gid,'group_code',gcode,'duplicate',true,'order_ids',p_ids); END IF;
 PERFORM 1 FROM orders WHERE user_id=uid ORDER BY id FOR UPDATE;
 IF NOT p_historical AND EXISTS(SELECT 1 FROM orders WHERE id=ANY(p_ids) AND (status IN ('delivered','cancelled','shipped','refunded','cancellation_requested') OR (origin='auction' AND status NOT IN ('paid','preparing','separated','awaiting_pickup','cards_pending_delivery')))) THEN RAISE EXCEPTION 'Há pedidos que não podem ser incluídos'; END IF;
 IF p_service IS NOT NULL AND NOT EXISTS(SELECT 1 FROM service_orders WHERE id=p_service AND user_id=uid) THEN RAISE EXCEPTION 'OS não pertence ao cliente'; END IF;
 mode:=p_data->>'schedule_kind'; at_time:=nullif(p_data->>'scheduled_at','')::timestamptz;
 IF NOT p_historical THEN
 IF coalesce(p_data->>'shipping_method','') NOT IN ('arrange','fixed','card_stack','arte_em_cards') THEN RAISE EXCEPTION 'Modalidade inválida'; END IF;
 IF mode IS NOT NULL THEN
 IF mode NOT IN ('pickup','delivery','event') OR at_time IS NULL OR at_time<now()+interval '24 hours' THEN RAISE EXCEPTION 'Agendamentos exigem 24h de antecedência'; END IF;
 local_at:=at_time AT TIME ZONE 'America/Fortaleza';
 IF mode='pickup' AND (extract(isodow from local_at) NOT BETWEEN 1 AND 5 OR local_at::time<'14:00' OR local_at::time>='19:00' OR extract(minute from local_at)::integer%30<>0 OR extract(second from local_at)<>0) THEN RAISE EXCEPTION 'Horário de retirada indisponível'; END IF;
 IF mode='delivery' AND (extract(isodow from local_at)<>4 OR local_at::time<>'19:00') THEN RAISE EXCEPTION 'Entrega em mãos: quintas às 19h'; END IF;
 IF mode='event' THEN
 SELECT * INTO ev FROM events WHERE id=(p_data->>'event_id')::uuid AND active;
 IF NOT FOUND OR local_at::date NOT BETWEEN ev.start_date AND ev.end_date THEN RAISE EXCEPTION 'Evento indisponível'; END IF;
 day_start:=coalesce((ev.per_day_times->to_char(local_at,'YYYY-MM-DD')->>'start')::time,ev.start_time);
 day_end:=coalesce((ev.per_day_times->to_char(local_at,'YYYY-MM-DD')->>'end')::time,ev.end_time);
 IF now()>((local_at::date+day_start) AT TIME ZONE 'America/Fortaleza')-interval '24 hours' OR local_at::time<day_start OR local_at::time>=day_end OR extract(epoch from (local_at::time-day_start))::integer%3600<>0 THEN RAISE EXCEPTION 'Horário do evento indisponível'; END IF;
 END IF;
 END IF;
 IF mode='delivery' AND public.hand_delivery_fee_cents(p_data) IS NULL THEN RAISE EXCEPTION 'Entrega em mãos somente Aracaju, Barra dos Coqueiros e Marcos Freire 1 e 2'; END IF;
 IF p_data->>'shipping_method'='fixed' AND regexp_replace(coalesce(p_data->>'cep',''),'\D','','g') ~ '^490[0-9]{5}$' THEN RAISE EXCEPTION 'Correios não disponível em Aracaju'; END IF;
 IF mode='delivery' AND coalesce((p_data->>'group_shipping_cents')::integer,0) IS DISTINCT FROM public.hand_delivery_fee_cents(p_data) THEN RAISE EXCEPTION 'Taxa de entrega inválida para o endereço'; END IF;
 END IF;
 IF coalesce((p_data->>'group_shipping_cents')::integer,0)<0 THEN RAISE EXCEPTION 'Frete inválido'; END IF;
 SELECT coalesce(jsonb_object_agg(key,value),'{}') INTO safe FROM jsonb_each(p_data) WHERE key IN ('shipping_method','schedule_kind','scheduled_at','event_id','notes','cep','street','number','complement','neighborhood','city','state','recipient_name','phone','hand_delivery_fee_status','group_shipping_cents','reschedule_required','service_code');
 gid:=coalesce(p_existing,gen_random_uuid());
 IF p_existing IS NOT NULL THEN
 SELECT fulfillment_group_code INTO gcode FROM orders WHERE fulfillment_group_id=gid AND user_id=uid LIMIT 1;
 IF gcode IS NULL THEN RAISE EXCEPTION 'Grupo não encontrado'; END IF;
 IF EXISTS(SELECT 1 FROM orders WHERE fulfillment_group_id=gid AND NOT id=ANY(p_ids) AND status NOT IN ('delivered','cancelled','shipped','refunded') AND fulfillment_data IS DISTINCT FROM safe AND (fulfillment_data->>'scheduled_at' IS DISTINCT FROM safe->>'scheduled_at' OR fulfillment_data->>'schedule_kind' IS DISTINCT FROM safe->>'schedule_kind')) THEN RAISE EXCEPTION 'Inclua todos os pedidos do grupo para alterar o agendamento'; END IF;
 ELSE gcode:=nextval('public.fulfillment_group_code_seq'); END IF;
 SELECT array_agg(DISTINCT fulfillment_group_id) INTO old_groups FROM orders WHERE id=ANY(p_ids) AND fulfillment_group_id IS NOT NULL AND fulfillment_group_id<>gid;
 FOR o IN SELECT * FROM orders WHERE id=ANY(p_ids) ORDER BY id LOOP
 prev:=coalesce(o.fulfillment_data,jsonb_build_object('shipping_method',o.shipping_method,'schedule_kind',o.schedule_kind,'scheduled_at',o.scheduled_at,'event_id',o.event_id));
 UPDATE orders SET fulfillment_group_id=gid,fulfillment_group_code=gcode,fulfillment_service_order_id=p_service,is_group_primary=false,fulfillment_operation_key=p_key,
 fulfillment_data=CASE WHEN p_historical AND o.status IN ('delivered','cancelled','shipped','refunded') THEN fulfillment_data ELSE safe||jsonb_build_object('shipping_cost_cents',0,'reschedule_required',coalesce((safe->>'reschedule_required')::boolean,false)) END,
 fulfillment_history=fulfillment_history||jsonb_build_array(jsonb_build_object('at',now(),'actor',auth.uid(),'group_id',gid,'orders',p_ids,'previous',prev,'next',safe,'action','Modalidade definida em grupo'))
 WHERE id=o.id;
 END LOOP;
 FOREACH old_group IN ARRAY coalesce(old_groups,'{}') LOOP PERFORM public.fulfillment_rebalance(old_group); END LOOP;
 PERFORM public.fulfillment_rebalance(gid);
 RETURN jsonb_build_object('group_id',gid,'group_code',gcode,'order_ids',p_ids,'duplicate',false);
END $function$
;

CREATE OR REPLACE FUNCTION public.hub_pix_group_snapshot(p_group uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE owner_id uuid; d jsonb; ids uuid[]; at_time timestamptz;
BEGIN
  SELECT user_id INTO owner_id FROM public.orders WHERE fulfillment_group_id=p_group ORDER BY id LIMIT 1;
  IF owner_id IS NULL THEN RAISE EXCEPTION 'Grupo não encontrado' USING ERRCODE='22023'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(owner_id::text,6913));
  PERFORM 1 FROM public.orders WHERE user_id=owner_id ORDER BY id FOR UPDATE;
  SELECT fulfillment_data INTO d FROM public.orders WHERE fulfillment_group_id=p_group AND is_group_primary;
  IF d IS NULL OR (SELECT count(*) FROM public.orders WHERE fulfillment_group_id=p_group AND is_group_primary)<>1 THEN
    RAISE EXCEPTION 'Grupo sem pedido principal único' USING ERRCODE='22023';
  END IF;
  IF NOT EXISTS(SELECT 1 FROM auth.users WHERE id=owner_id AND deleted_at IS NULL AND (banned_until IS NULL OR banned_until<now())) THEN
    RAISE EXCEPTION 'Conta inativa' USING ERRCODE='42501';
  END IF;
  IF EXISTS(SELECT 1 FROM public.orders WHERE fulfillment_group_id=p_group AND
    (user_id IS DISTINCT FROM owner_id OR status NOT IN ('paid','preparing','separated','awaiting_pickup','cards_pending_delivery')
      OR nullif(tracking_code,'') IS NOT NULL OR nullif(tracking_url,'') IS NOT NULL
      OR (fulfillment_data - 'shipping_cost_cents' - 'group_primary_order_id') IS DISTINCT FROM (d - 'shipping_cost_cents' - 'group_primary_order_id'))) THEN
    RAISE EXCEPTION 'Grupo mudou ou contém pedidos indisponíveis' USING ERRCODE='22023';
  END IF;
  at_time:=nullif(d->>'scheduled_at','')::timestamptz;
  IF d->>'shipping_method' IS DISTINCT FROM 'arrange' OR d->>'schedule_kind' IS DISTINCT FROM 'delivery'
    OR public.hand_delivery_fee_cents(d) IS NULL
    OR (d->>'group_shipping_cents')::integer IS DISTINCT FROM public.hand_delivery_fee_cents(d)
    OR at_time IS NULL OR extract(isodow FROM at_time AT TIME ZONE 'America/Fortaleza')<>4
    OR (at_time AT TIME ZONE 'America/Fortaleza')::time<>'19:00:00' THEN
    RAISE EXCEPTION 'Entrega em mãos inválida' USING ERRCODE='22023';
  END IF;
  SELECT array_agg(id ORDER BY id) INTO ids FROM public.orders WHERE fulfillment_group_id=p_group;
  RETURN jsonb_build_object('user_id',owner_id,'order_ids',ids,'fulfillment',d - 'shipping_cost_cents' - 'group_primary_order_id');
END $function$
;

CREATE OR REPLACE FUNCTION public.hub_prepare_group_pix(p_group uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE actor uuid:=auth.uid(); owner_id uuid; snapshot jsonb; payment public.hub_fee_payments; deadline timestamptz; next_attempt integer;
BEGIN
  IF actor IS NULL OR NOT EXISTS(SELECT 1 FROM auth.users WHERE id=actor AND deleted_at IS NULL AND (banned_until IS NULL OR banned_until<now())) THEN
    RAISE EXCEPTION 'Acesso negado' USING ERRCODE='42501';
  END IF;
  SELECT user_id INTO owner_id FROM public.orders WHERE fulfillment_group_id=p_group ORDER BY id LIMIT 1;
  IF owner_id IS NULL OR (owner_id<>actor AND NOT public.has_role(actor,'admin')) THEN
    RAISE EXCEPTION 'Acesso negado' USING ERRCODE='42501';
  END IF;
  snapshot:=public.hub_pix_group_snapshot(p_group);
  -- Recheck under the transaction lock: a cached context never authorizes a write.
  IF NOT EXISTS(SELECT 1 FROM auth.users WHERE id=actor AND deleted_at IS NULL AND (banned_until IS NULL OR banned_until<now())) OR
    (snapshot->>'user_id')::uuid IS DISTINCT FROM owner_id OR
    (owner_id<>actor AND NOT public.has_role(auth.uid(),'admin')) THEN
    RAISE EXCEPTION 'Grupo mudou ou acesso revogado' USING ERRCODE='42501';
  END IF;
  INSERT INTO public.hub_group_progress(group_id,user_id,schedule_state) VALUES(p_group,owner_id,'scheduled') ON CONFLICT DO NOTHING;
  PERFORM 1 FROM public.hub_group_progress WHERE group_id=p_group AND user_id=owner_id AND schedule_state NOT IN ('cancelled','completed') FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Controle do grupo indisponível' USING ERRCODE='22023'; END IF;
  SELECT * INTO payment FROM public.hub_fee_payments WHERE group_id=p_group AND status IN ('pending','paid') FOR UPDATE;
  IF FOUND THEN
    IF payment.schedule_snapshot IS DISTINCT FROM snapshot THEN RAISE EXCEPTION 'Agendamento mudou; pagamento precisa de revisão' USING ERRCODE='22023'; END IF;
    RETURN to_jsonb(payment);
  END IF;
  deadline:=(snapshot->'fulfillment'->>'scheduled_at')::timestamptz-interval '24 hours';
  IF deadline<=now() THEN RAISE EXCEPTION 'Prazo de pagamento encerrado' USING ERRCODE='22023'; END IF;
  IF snapshot->'fulfillment'->>'hand_delivery_fee_status' IS DISTINCT FROM 'pending' THEN
    RAISE EXCEPTION 'Taxa já confirmada ou indisponível; não gerar nova cobrança' USING ERRCODE='22023';
  END IF;
  SELECT coalesce(max(attempt_number),0)+1 INTO next_attempt FROM public.hub_fee_payments WHERE group_id=p_group;
  INSERT INTO public.hub_fee_payments(group_id,amount_cents,reference,attempt_number,expires_at,schedule_snapshot,created_by)
    VALUES(p_group,(snapshot->'fulfillment'->>'group_shipping_cents')::integer,'hub-pix-'||p_group::text||'-'||next_attempt,next_attempt,deadline,snapshot,actor) RETURNING * INTO payment;
  INSERT INTO public.hub_group_audit(group_id,actor_id,action,details)
    VALUES(p_group,actor,'pix_prepared',jsonb_build_object('payment_id',payment.id,'amount_cents',payment.amount_cents,'attempt_number',next_attempt,'provider_called',false));
  RETURN to_jsonb(payment);
END $function$
;
