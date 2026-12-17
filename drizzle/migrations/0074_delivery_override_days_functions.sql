-- Confirmação de grupos de envio/retirada: mesma regra de dia.

CREATE OR REPLACE FUNCTION public.fulfillment_apply(p_ids uuid[], p_data jsonb, p_key text, p_service uuid DEFAULT NULL::uuid, p_existing uuid DEFAULT NULL::uuid, p_historical boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE uid uuid; gid uuid; gcode bigint; old_groups uuid[]; old_group uuid; o record; mode text; at_time timestamptz; local_at timestamp; prev jsonb; safe jsonb; ev record; day_start time; day_end time; actor uuid:=auth.uid(); is_admin boolean:=false; override_reason text:=nullif(btrim(p_data->>'admin_exception_reason'),''); rules text[]:=ARRAY[]::text[];
BEGIN
 IF coalesce(array_length(p_ids,1),0)=0 OR array_length(p_ids,1)>500 OR length(coalesce(p_key,''))<8 THEN RAISE EXCEPTION 'Seleção inválida'; END IF;
 -- Only a live caller JWT may authorize administrative schedule exceptions.
 IF auth.role()='authenticated' AND actor IS NOT NULL THEN
   PERFORM 1 FROM auth.users WHERE id=actor AND deleted_at IS NULL AND (banned_until IS NULL OR banned_until<=now()) FOR SHARE;
   IF NOT FOUND THEN RAISE EXCEPTION 'Acesso negado' USING ERRCODE='42501'; END IF;
   PERFORM 1 FROM public.user_roles WHERE user_id=actor AND role='admin' FOR SHARE;
   is_admin:=FOUND AND public.has_role(actor,'admin');
   IF NOT is_admin OR p_historical IS DISTINCT FROM false THEN RAISE EXCEPTION 'Acesso negado' USING ERRCODE='42501'; END IF;
   PERFORM p_key::uuid;
 ELSIF coalesce(auth.role(),'')<>'service_role' OR override_reason IS NOT NULL THEN
   RAISE EXCEPTION 'Acesso negado' USING ERRCODE='42501';
 END IF;
 SELECT user_id INTO uid FROM orders WHERE id=p_ids[1];
 IF uid IS NULL THEN RAISE EXCEPTION 'Pedido não encontrado'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(uid::text,6913));
 IF (SELECT count(*) FROM orders WHERE id=ANY(p_ids) AND user_id=uid)<>(SELECT count(DISTINCT x) FROM unnest(p_ids) x) THEN RAISE EXCEPTION 'Pedidos não pertencem ao mesmo cliente'; END IF;
 SELECT fulfillment_group_id,fulfillment_group_code INTO gid,gcode FROM orders WHERE fulfillment_operation_key=p_key LIMIT 1;
 IF gid IS NOT NULL THEN
 IF is_admin AND EXISTS(SELECT 1 FROM public.schedule_exceptions WHERE operation_key=p_key::uuid AND (admin_id<>actor OR reason IS DISTINCT FROM override_reason)) THEN RAISE EXCEPTION 'A confirmação já foi usada para outra exceção'; END IF;
 IF EXISTS(SELECT 1 FROM orders WHERE fulfillment_operation_key=p_key AND (NOT id=ANY(p_ids) OR fulfillment_data->>'shipping_method' IS DISTINCT FROM p_data->>'shipping_method' OR fulfillment_data->>'scheduled_at' IS DISTINCT FROM p_data->>'scheduled_at')) OR EXISTS(SELECT 1 FROM orders WHERE id=ANY(p_ids) AND fulfillment_operation_key IS DISTINCT FROM p_key) THEN RAISE EXCEPTION 'A confirmação já foi usada para outra escolha'; END IF;
 RETURN jsonb_build_object('group_id',gid,'group_code',gcode,'duplicate',true,'order_ids',p_ids); END IF;
 PERFORM 1 FROM orders WHERE user_id=uid ORDER BY id FOR UPDATE;
 IF NOT p_historical AND EXISTS(SELECT 1 FROM orders WHERE id=ANY(p_ids) AND (status IN ('delivered','cancelled','shipped','refunded','cancellation_requested') OR (origin='auction' AND status NOT IN ('paid','preparing','separated','awaiting_pickup','cards_pending_delivery')))) THEN RAISE EXCEPTION 'Há pedidos que não podem ser incluídos'; END IF;
 IF p_service IS NOT NULL AND NOT EXISTS(SELECT 1 FROM service_orders WHERE id=p_service AND user_id=uid) THEN RAISE EXCEPTION 'OS não pertence ao cliente'; END IF;
 mode:=p_data->>'schedule_kind'; at_time:=nullif(p_data->>'scheduled_at','')::timestamptz;
 IF NOT p_historical THEN
 IF coalesce(p_data->>'shipping_method','') NOT IN ('arrange','fixed','card_stack','arte_em_cards') THEN RAISE EXCEPTION 'Modalidade inválida'; END IF;
 IF mode IS NOT NULL THEN
 IF mode NOT IN ('pickup','delivery','event') OR at_time IS NULL THEN RAISE EXCEPTION 'Agendamento inválido'; END IF;
 local_at:=at_time AT TIME ZONE 'America/Fortaleza';
 IF at_time<now() THEN rules:=array_append(rules,'past');
 ELSIF at_time<now()+interval '24 hours' THEN rules:=array_append(rules,'lead24h'); END IF;
 IF mode='pickup' THEN
   IF extract(isodow from local_at) NOT BETWEEN 1 AND 5 THEN rules:=array_append(rules,'weekday'); END IF;
   IF local_at::time<'14:00' OR local_at::time>='19:00' OR extract(minute from local_at)::integer%30<>0 OR extract(second from local_at)<>0 THEN rules:=array_append(rules,'slot'); END IF;
 END IF;
 IF mode='delivery' THEN
   IF NOT public.is_delivery_day_allowed(local_at::date) THEN rules:=array_append(rules,'weekday'); END IF;
   IF local_at::time<>'19:00' THEN rules:=array_append(rules,'slot'); END IF;
 END IF;
 IF mode='event' THEN
   SELECT * INTO ev FROM events WHERE id=(p_data->>'event_id')::uuid;
   IF NOT FOUND THEN RAISE EXCEPTION 'Evento não encontrado'; END IF;
   IF NOT ev.active THEN rules:=array_append(rules,'eventInactive'); END IF;
   day_start:=coalesce((ev.per_day_times->to_char(local_at,'YYYY-MM-DD')->>'start')::time,ev.start_time);
   day_end:=coalesce((ev.per_day_times->to_char(local_at,'YYYY-MM-DD')->>'end')::time,ev.end_time);
   IF local_at::date NOT BETWEEN ev.start_date AND ev.end_date OR local_at::time<day_start OR local_at::time>=day_end OR extract(epoch from (local_at::time-day_start))::integer%3600<>0 THEN rules:=array_append(rules,'eventWindow'); END IF;
   IF now()>((local_at::date+day_start) AT TIME ZONE 'America/Fortaleza')-interval '24 hours' AND NOT ('past'=ANY(rules) OR 'lead24h'=ANY(rules)) THEN rules:=array_append(rules,'lead24h'); END IF;
 END IF;
 IF cardinality(rules)>0 THEN
   IF NOT is_admin THEN RAISE EXCEPTION 'Agendamento fora da regra padrão (antecedência mínima de 24h)'; END IF;
   IF length(coalesce(override_reason,'')) NOT BETWEEN 3 AND 300 THEN RAISE EXCEPTION 'Informe o motivo da exceção (3 a 300 caracteres)'; END IF;
 END IF;
 END IF;
 IF mode='delivery' AND public.hand_delivery_fee_cents(p_data) IS NULL THEN RAISE EXCEPTION 'Endereço fora da área de entrega'; END IF;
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
 IF cardinality(rules)>0 THEN
 INSERT INTO public.schedule_exceptions(order_id,group_id,operation_key,admin_id,admin_email,rules,reason,previous_value,new_value,mode,scheduled_at,source,affected_count)
 VALUES(o.id,gid,p_key::uuid,actor,nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'email',rules,override_reason,prev::text,safe::text,mode,at_time,'Editar envio/retirada (grupo)',cardinality(p_ids));
 END IF;
 UPDATE orders SET fulfillment_group_id=gid,fulfillment_group_code=gcode,fulfillment_service_order_id=p_service,is_group_primary=false,fulfillment_operation_key=p_key,
 fulfillment_data=CASE WHEN p_historical AND o.status IN ('delivered','cancelled','shipped','refunded') THEN fulfillment_data ELSE safe||jsonb_build_object('shipping_cost_cents',0,'reschedule_required',coalesce((safe->>'reschedule_required')::boolean,false)) END,
 fulfillment_history=fulfillment_history||jsonb_build_array(jsonb_build_object('at',now(),'actor',auth.uid(),'group_id',gid,'orders',p_ids,'previous',prev,'next',safe,'action','Modalidade definida em grupo'))
 WHERE id=o.id;
 END LOOP;
 FOREACH old_group IN ARRAY coalesce(old_groups,'{}') LOOP PERFORM public.fulfillment_rebalance(old_group); END LOOP;
 PERFORM public.fulfillment_rebalance(gid);
 RETURN jsonb_build_object('group_id',gid,'group_code',gcode,'order_ids',p_ids,'duplicate',false);
END $function$;

-- Pix do grupo no Hub de Retirada e Envio: mesma regra de dia.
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
    OR at_time IS NULL OR NOT public.is_delivery_day_allowed((at_time AT TIME ZONE 'America/Fortaleza')::date)
    OR (at_time AT TIME ZONE 'America/Fortaleza')::time<>'19:00:00' THEN
    RAISE EXCEPTION 'Entrega em mãos inválida' USING ERRCODE='22023';
  END IF;
  SELECT array_agg(id ORDER BY id) INTO ids FROM public.orders WHERE fulfillment_group_id=p_group;
  RETURN jsonb_build_object('user_id',owner_id,'order_ids',ids,'fulfillment',d - 'shipping_cost_cents' - 'group_primary_order_id');
END $function$;
