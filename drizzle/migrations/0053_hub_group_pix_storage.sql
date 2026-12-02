-- Additive storage only. No order changes and no provider calls.
ALTER TABLE public.hub_fee_payments
  ADD COLUMN currency text NOT NULL DEFAULT 'BRL' CHECK (currency = 'BRL'),
  ADD COLUMN payment_method text NOT NULL DEFAULT 'pix' CHECK (payment_method = 'pix'),
  ADD COLUMN pix_qr_code text,
  ADD COLUMN pix_qr_code_base64 text,
  ADD COLUMN paid_at timestamptz,
  ADD COLUMN provider_status text,
  ADD COLUMN provider_checked_at timestamptz,
  ADD COLUMN creation_state text NOT NULL DEFAULT 'not_started' CHECK (creation_state IN ('not_started','unknown','created','rejected')),
  ADD COLUMN last_error text,
  ADD COLUMN schedule_snapshot jsonb,
  ADD COLUMN created_by uuid;
CREATE INDEX hub_group_progress_user_idx ON public.hub_group_progress(user_id, created_at DESC);
CREATE UNIQUE INDEX hub_fee_payments_one_open_idx ON public.hub_fee_payments(group_id) WHERE status IN ('pending','paid');

-- Uses the same customer lock as fulfillment_apply and never updates orders.
CREATE FUNCTION public.hub_pix_group_snapshot(p_group uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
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
    OR (d->>'group_shipping_cents')::integer IS DISTINCT FROM 1500
    OR lower(btrim(d->>'city')) IS DISTINCT FROM 'aracaju'
    OR coalesce(upper(btrim(d->>'state')),'') NOT IN ('SE','SERGIPE')
    OR coalesce(regexp_replace(d->>'cep','\D','','g'),'') !~ '^490[0-9]{5}$'
    OR at_time IS NULL OR extract(isodow FROM at_time AT TIME ZONE 'America/Fortaleza')<>4
    OR (at_time AT TIME ZONE 'America/Fortaleza')::time<>'19:00:00' THEN
    RAISE EXCEPTION 'Entrega em mãos inválida' USING ERRCODE='22023';
  END IF;
  SELECT array_agg(id ORDER BY id) INTO ids FROM public.orders WHERE fulfillment_group_id=p_group;
  RETURN jsonb_build_object('user_id',owner_id,'order_ids',ids,'fulfillment',d - 'shipping_cost_cents' - 'group_primary_order_id');
END $$;
REVOKE ALL ON FUNCTION public.hub_pix_group_snapshot(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.hub_pix_group_snapshot(uuid) TO service_role;

CREATE FUNCTION public.hub_prepare_group_pix(p_group uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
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
    VALUES(p_group,1500,'hub-pix-'||p_group::text||'-'||next_attempt,next_attempt,deadline,snapshot,actor) RETURNING * INTO payment;
  INSERT INTO public.hub_group_audit(group_id,actor_id,action,details)
    VALUES(p_group,actor,'pix_prepared',jsonb_build_object('payment_id',payment.id,'amount_cents',1500,'attempt_number',next_attempt,'provider_called',false));
  RETURN to_jsonb(payment);
END $$;
REVOKE ALL ON FUNCTION public.hub_prepare_group_pix(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.hub_prepare_group_pix(uuid) TO authenticated;

-- Provider operations are service-only, never callable by a customer/admin JWT.
-- Callers must fetch the authoritative Mercado Pago response before saving/confirming.
CREATE FUNCTION public.hub_save_group_pix(p_payment uuid,p_provider_id text,p_reference text,p_amount numeric,p_currency text,p_method text,p_code text,p_image text,p_expires timestamptz) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE payment public.hub_fee_payments; snapshot jsonb;
BEGIN
  SELECT * INTO payment FROM public.hub_fee_payments WHERE id=p_payment;
  IF NOT FOUND THEN RAISE EXCEPTION 'Pagamento não encontrado' USING ERRCODE='22023'; END IF;
  snapshot:=public.hub_pix_group_snapshot(payment.group_id);
  SELECT * INTO payment FROM public.hub_fee_payments WHERE id=p_payment FOR UPDATE;
  IF payment.schedule_snapshot IS DISTINCT FROM snapshot OR payment.status<>'pending'
    OR p_provider_id IS NULL OR p_provider_id !~ '^[0-9]+$'
    OR p_reference IS DISTINCT FROM payment.reference OR p_amount IS DISTINCT FROM payment.amount_cents::numeric/100
    OR p_currency IS DISTINCT FROM 'BRL' OR p_method IS DISTINCT FROM 'pix'
    OR nullif(p_code,'') IS NULL OR nullif(p_image,'') IS NULL
    OR p_expires IS NULL OR p_expires<=now() OR p_expires>payment.expires_at THEN
    RAISE EXCEPTION 'Pix não corresponde ao grupo ou prazo' USING ERRCODE='22023';
  END IF;
  IF payment.mercadopago_id IS NOT NULL THEN
    IF payment.mercadopago_id IS DISTINCT FROM p_provider_id OR payment.pix_qr_code IS DISTINCT FROM p_code OR payment.pix_qr_code_base64 IS DISTINCT FROM p_image OR payment.expires_at IS DISTINCT FROM p_expires THEN
      RAISE EXCEPTION 'Pix já registrado com outros dados' USING ERRCODE='22023';
    END IF;
    RETURN to_jsonb(payment);
  END IF;
  UPDATE public.hub_fee_payments SET mercadopago_id=p_provider_id,pix_qr_code=p_code,pix_qr_code_base64=p_image,
    expires_at=p_expires,creation_state='created',provider_status='pending',last_error=NULL,updated_at=now() WHERE id=p_payment RETURNING * INTO payment;
  INSERT INTO public.hub_group_audit(group_id,action,details) VALUES(payment.group_id,'pix_created',jsonb_build_object('payment_id',payment.id,'provider_id',p_provider_id));
  RETURN to_jsonb(payment);
END $$;
REVOKE ALL ON FUNCTION public.hub_save_group_pix(uuid,text,text,numeric,text,text,text,text,timestamptz) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.hub_save_group_pix(uuid,text,text,numeric,text,text,text,text,timestamptz) TO service_role;

CREATE FUNCTION public.hub_confirm_group_pix(p_payment uuid,p_provider_id text,p_reference text,p_amount numeric,p_currency text,p_method text,p_status text,p_approved_at timestamptz) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE payment public.hub_fee_payments; snapshot jsonb;
BEGIN
  SELECT * INTO payment FROM public.hub_fee_payments WHERE id=p_payment;
  IF NOT FOUND THEN RAISE EXCEPTION 'Pagamento não encontrado' USING ERRCODE='22023'; END IF;
  snapshot:=public.hub_pix_group_snapshot(payment.group_id);
  SELECT * INTO payment FROM public.hub_fee_payments WHERE id=p_payment FOR UPDATE;
  IF p_provider_id IS NULL OR p_provider_id !~ '^[0-9]+$' OR payment.mercadopago_id IS DISTINCT FROM p_provider_id
    OR p_reference IS DISTINCT FROM payment.reference OR p_amount IS DISTINCT FROM payment.amount_cents::numeric/100
    OR p_currency IS DISTINCT FROM 'BRL' OR p_method IS DISTINCT FROM 'pix' THEN
    RAISE EXCEPTION 'Pagamento não corresponde ao grupo' USING ERRCODE='22023';
  END IF;
  IF payment.status='paid' THEN RETURN jsonb_build_object('confirmed',true,'duplicate',true,'payment_id',payment.id); END IF;
  UPDATE public.hub_fee_payments SET provider_status=p_status,provider_checked_at=now(),updated_at=now() WHERE id=p_payment;
  IF p_status IS DISTINCT FROM 'approved' THEN RETURN jsonb_build_object('confirmed',false,'payment_id',payment.id); END IF;
  IF payment.schedule_snapshot IS DISTINCT FROM snapshot OR payment.status<>'pending' OR p_approved_at IS NULL OR p_approved_at>=payment.expires_at OR p_approved_at<payment.created_at OR p_approved_at>now() THEN
    INSERT INTO public.hub_group_audit(group_id,action,details) VALUES(payment.group_id,'pix_needs_review',jsonb_build_object('payment_id',payment.id,'provider_id',p_provider_id));
    RETURN jsonb_build_object('confirmed',false,'needs_review',true,'payment_id',payment.id);
  END IF;
  UPDATE public.hub_fee_payments SET status='paid',paid_at=p_approved_at,last_error=NULL,updated_at=now() WHERE id=p_payment;
  INSERT INTO public.hub_group_audit(group_id,action,details) VALUES(payment.group_id,'pix_paid',jsonb_build_object('payment_id',payment.id,'provider_id',p_provider_id,'amount_cents',payment.amount_cents));
  RETURN jsonb_build_object('confirmed',true,'duplicate',false,'payment_id',payment.id);
END $$;
REVOKE ALL ON FUNCTION public.hub_confirm_group_pix(uuid,text,text,numeric,text,text,text,timestamptz) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.hub_confirm_group_pix(uuid,text,text,numeric,text,text,text,timestamptz) TO service_role;

CREATE FUNCTION public.hub_recover_group_pix(p_group uuid,p_code bigint,p_scheduled_at timestamptz) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(),'admin') OR NOT EXISTS(SELECT 1 FROM auth.users WHERE id=auth.uid() AND deleted_at IS NULL AND (banned_until IS NULL OR banned_until<now())) THEN
    RAISE EXCEPTION 'Administrador ativo obrigatório' USING ERRCODE='42501';
  END IF;
  PERFORM public.hub_pix_group_snapshot(p_group);
  IF p_code IS NULL OR p_scheduled_at IS NULL OR NOT EXISTS(SELECT 1 FROM public.orders WHERE fulfillment_group_id=p_group AND fulfillment_group_code=p_code AND is_group_primary AND (fulfillment_data->>'scheduled_at')::timestamptz=p_scheduled_at) THEN
    RAISE EXCEPTION 'Grupo ou agendamento mudou' USING ERRCODE='22023';
  END IF;
  RETURN public.hub_prepare_group_pix(p_group);
END $$;
REVOKE ALL ON FUNCTION public.hub_recover_group_pix(uuid,bigint,timestamptz) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.hub_recover_group_pix(uuid,bigint,timestamptz) TO authenticated;
