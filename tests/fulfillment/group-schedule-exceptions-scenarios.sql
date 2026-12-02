CREATE FUNCTION public.test_assert(ok boolean, rule text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN IF ok IS DISTINCT FROM true THEN RAISE EXCEPTION 'Assertion failed: %',rule; END IF; END $$;
CREATE FUNCTION public.test_denied(statement text, code text DEFAULT 'P0001') RETURNS void LANGUAGE plpgsql AS $$
BEGIN
 BEGIN EXECUTE statement; EXCEPTION WHEN OTHERS THEN IF SQLSTATE=code THEN RETURN; ELSE RAISE; END IF; END;
 RAISE EXCEPTION 'Unexpectedly allowed: %',statement;
END $$;
INSERT INTO auth.users(id) VALUES ('20000000-0000-0000-0000-000000000001'),('20000000-0000-0000-0000-000000000002'),('20000000-0000-0000-0000-000000000003');
INSERT INTO public.user_roles VALUES ('20000000-0000-0000-0000-000000000003','admin');
INSERT INTO public.orders(id,user_id,status,origin,total_cents,shipping_method,shipping_cost_cents,stock_decremented)
VALUES ('10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001','paid','auction',7196,'fixed',1216,true),
('10000000-0000-0000-0000-000000000002','20000000-0000-0000-0000-000000000002','paid','site',2000,'fixed',500,true),
('10000000-0000-0000-0000-000000000003','20000000-0000-0000-0000-000000000001','pending','auction',3000,'fixed',500,false);
CREATE TABLE public.orders_before AS SELECT * FROM public.orders;
CREATE TABLE public.test_choice AS SELECT jsonb_build_object('shipping_method','arrange','schedule_kind','delivery','scheduled_at',now()+interval '1 hour','city','Nossa Senhora do Socorro','state','SE','neighborhood','Marcos Freire I','group_shipping_cents',2500,'hand_delivery_fee_status','pending','admin_exception_reason','Combinado pelo WhatsApp') AS data;
GRANT SELECT ON public.test_choice TO authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.test_assert(boolean,text),public.test_denied(text,text) TO authenticated,service_role;
SELECT set_config('request.jwt.claim.role','authenticated',false),set_config('request.jwt.claim.sub','20000000-0000-0000-0000-000000000003',false);
SET ROLE authenticated;
-- Admin cannot skip the reason, area, fee, eligibility, or same-owner checks.
SELECT test_denied($q$SELECT fulfillment_apply(ARRAY['10000000-0000-0000-0000-000000000001']::uuid[],(SELECT data-'admin_exception_reason' FROM test_choice),'40000000-0000-0000-0000-000000000001')$q$);
SELECT test_denied($q$SELECT fulfillment_apply(ARRAY['10000000-0000-0000-0000-000000000001']::uuid[],(SELECT data||'{"admin_exception_reason":"a"}' FROM test_choice),'40000000-0000-0000-0000-000000000001')$q$);
SELECT test_denied($q$SELECT fulfillment_apply(ARRAY['10000000-0000-0000-0000-000000000001']::uuid[],(SELECT data||'{"city":"Itabaiana"}' FROM test_choice),'40000000-0000-0000-0000-000000000001')$q$);
SELECT test_denied($q$SELECT fulfillment_apply(ARRAY['10000000-0000-0000-0000-000000000001']::uuid[],(SELECT data||'{"group_shipping_cents":1500}' FROM test_choice),'40000000-0000-0000-0000-000000000001')$q$);
SELECT test_denied($q$SELECT fulfillment_apply(ARRAY['10000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000002']::uuid[],(SELECT data FROM test_choice),'40000000-0000-0000-0000-000000000001')$q$);
SELECT test_denied($q$SELECT fulfillment_apply(ARRAY['10000000-0000-0000-0000-000000000003']::uuid[],(SELECT data FROM test_choice),'40000000-0000-0000-0000-000000000001')$q$);
SELECT test_denied($q$SELECT fulfillment_apply(ARRAY['10000000-0000-0000-0000-000000000001']::uuid[],(SELECT data FROM test_choice),'40000000-0000-0000-0000-000000000001',NULL,NULL,true)$q$,'42501');
SELECT test_denied($q$SELECT fulfillment_apply(ARRAY['10000000-0000-0000-0000-000000000001']::uuid[],(SELECT data FROM test_choice),'40000000-0000-0000-0000-000000000001',NULL,NULL,NULL)$q$,'42501');
-- The confirmed operation writes the overlay and exception together, and retries once.
SELECT fulfillment_apply(ARRAY['10000000-0000-0000-0000-000000000001']::uuid[],(SELECT data FROM test_choice),'40000000-0000-0000-0000-000000000001');
SELECT test_assert((fulfillment_apply(ARRAY['10000000-0000-0000-0000-000000000001']::uuid[],(SELECT data FROM test_choice),'40000000-0000-0000-0000-000000000001')->>'duplicate')::boolean,'idempotent confirmation');
SELECT test_assert((SELECT count(*)=1 FROM schedule_exceptions WHERE reason='Combinado pelo WhatsApp' AND 'lead24h'=ANY(rules) AND admin_id=auth.uid()),'one immutable exception attributed to JWT admin');
SELECT test_denied($q$SELECT fulfillment_apply(ARRAY['10000000-0000-0000-0000-000000000001']::uuid[],(SELECT data||'{"admin_exception_reason":"Outro motivo"}' FROM test_choice),'40000000-0000-0000-0000-000000000001')$q$);
SELECT test_denied($q$UPDATE schedule_exceptions SET reason='Modificado'$q$,'42501');
SELECT test_denied($q$DELETE FROM schedule_exceptions$q$,'42501');
RESET ROLE;
SELECT test_assert((SELECT (fulfillment_data->>'group_shipping_cents')::integer=2500 FROM orders WHERE id='10000000-0000-0000-0000-000000000001'),'R$25 saved in operational overlay');
SELECT test_assert(NOT EXISTS(SELECT 1 FROM orders o JOIN orders_before b USING(id) WHERE (to_jsonb(o)-ARRAY['fulfillment_group_id','fulfillment_group_code','fulfillment_service_order_id','is_group_primary','fulfillment_operation_key','fulfillment_data','fulfillment_history']) IS DISTINCT FROM (to_jsonb(b)-ARRAY['fulfillment_group_id','fulfillment_group_code','fulfillment_service_order_id','is_group_primary','fulfillment_operation_key','fulfillment_data','fulfillment_history'])),'all original auction, payment, stock, address, status and financial fields unchanged');
-- Ordinary customers cannot read audit or forge an admin exception.
SELECT set_config('request.jwt.claim.sub','20000000-0000-0000-0000-000000000001',false);
SET ROLE authenticated;
SELECT test_assert((SELECT count(*)=0 FROM schedule_exceptions),'customer audit RLS');
SELECT test_denied($q$SELECT fulfillment_apply(ARRAY['10000000-0000-0000-0000-000000000001']::uuid[],(SELECT data FROM test_choice),'40000000-0000-0000-0000-000000000002')$q$,'42501');
RESET ROLE;
-- Revoked or banned admins fail even with stale authenticated context, including retries.
SELECT set_config('request.jwt.claim.sub','20000000-0000-0000-0000-000000000003',false);
DELETE FROM user_roles WHERE user_id='20000000-0000-0000-0000-000000000003';
SET ROLE authenticated;
SELECT test_denied($q$SELECT fulfillment_apply(ARRAY['10000000-0000-0000-0000-000000000001']::uuid[],(SELECT data FROM test_choice),'40000000-0000-0000-0000-000000000001')$q$,'42501');
RESET ROLE;
INSERT INTO user_roles VALUES ('20000000-0000-0000-0000-000000000003','admin');
UPDATE auth.users SET banned_until=now()+interval '1 day' WHERE id='20000000-0000-0000-0000-000000000003';
SET ROLE authenticated;
SELECT test_denied($q$SELECT fulfillment_apply(ARRAY['10000000-0000-0000-0000-000000000001']::uuid[],(SELECT data FROM test_choice),'40000000-0000-0000-0000-000000000001')$q$,'42501');
RESET ROLE;
-- Existing service-only customer operations retain standard timing and cannot impersonate admin.
SELECT set_config('request.jwt.claim.role','service_role',false),set_config('request.jwt.claim.sub','',false);
SET ROLE service_role;
SELECT test_denied($q$SELECT fulfillment_apply(ARRAY['10000000-0000-0000-0000-000000000002']::uuid[],(SELECT data FROM test_choice),'customer-forged-exception')$q$,'42501');
SELECT test_denied($q$SELECT fulfillment_apply(ARRAY['10000000-0000-0000-0000-000000000002']::uuid[],(SELECT data-'admin_exception_reason' FROM test_choice),'customer-short-lead')$q$);
RESET ROLE;
-- Standard future customer schedules still work without an admin override.
SET ROLE service_role;
SELECT fulfillment_apply(ARRAY['10000000-0000-0000-0000-000000000002']::uuid[],(SELECT (data-'admin_exception_reason')||jsonb_build_object('scheduled_at',date_trunc('week',now() AT TIME ZONE 'America/Fortaleza') AT TIME ZONE 'America/Fortaleza'+interval '10 days 19 hours') FROM test_choice),'customer-standard-future');
RESET ROLE;
CREATE TABLE public.second_overlay_before AS SELECT fulfillment_data,fulfillment_group_id,fulfillment_operation_key FROM orders WHERE id='10000000-0000-0000-0000-000000000002';
-- Admin may choose non-standard days/times and inactive events, but must audit the actual rules.
UPDATE auth.users SET banned_until=NULL WHERE id='20000000-0000-0000-0000-000000000003';
INSERT INTO events(id,name,active,start_date,end_date,start_time,end_time) VALUES('50000000-0000-0000-0000-000000000001','Evento isolado',false,current_date,current_date,'14:00','19:00');
SELECT set_config('request.jwt.claim.role','authenticated',false),set_config('request.jwt.claim.sub','20000000-0000-0000-0000-000000000003',false);
SET ROLE authenticated;
SELECT fulfillment_apply(ARRAY['10000000-0000-0000-0000-000000000001']::uuid[],(SELECT data||jsonb_build_object('scheduled_at','2020-01-01T13:15:00Z') FROM test_choice),'40000000-0000-0000-0000-000000000003');
SELECT test_assert((SELECT rules @> ARRAY['past','weekday','slot'] FROM schedule_exceptions WHERE operation_key='40000000-0000-0000-0000-000000000003'),'retroactive weekday and time overrides recorded');
SELECT fulfillment_apply(ARRAY['10000000-0000-0000-0000-000000000001']::uuid[],(SELECT data||jsonb_build_object('schedule_kind','event','event_id','50000000-0000-0000-0000-000000000001','scheduled_at',now()+interval '10 days','group_shipping_cents',0) FROM test_choice),'40000000-0000-0000-0000-000000000004');
SELECT test_assert((SELECT rules @> ARRAY['eventInactive','eventWindow'] FROM schedule_exceptions WHERE operation_key='40000000-0000-0000-0000-000000000004'),'inactive and out-of-window event overrides recorded');
RESET ROLE;
-- Audit failure rolls back group changes as well.
UPDATE auth.users SET banned_until=NULL WHERE id='20000000-0000-0000-0000-000000000003';
CREATE FUNCTION public.fail_audit() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'Simulated audit failure'; END $$;
CREATE TRIGGER fail_audit BEFORE INSERT ON schedule_exceptions FOR EACH ROW EXECUTE FUNCTION fail_audit();
SELECT set_config('request.jwt.claim.role','authenticated',false),set_config('request.jwt.claim.sub','20000000-0000-0000-0000-000000000003',false);
SET ROLE authenticated;
SELECT test_denied($q$SELECT fulfillment_apply(ARRAY['10000000-0000-0000-0000-000000000002']::uuid[],(SELECT data FROM test_choice),'40000000-0000-0000-0000-000000000002')$q$);
RESET ROLE;
SELECT test_assert((SELECT to_jsonb(b)=jsonb_build_object('fulfillment_data',o.fulfillment_data,'fulfillment_group_id',o.fulfillment_group_id,'fulfillment_operation_key',o.fulfillment_operation_key) FROM orders o CROSS JOIN second_overlay_before b WHERE o.id='10000000-0000-0000-0000-000000000002'),'failed audit rolls back order overlay');
SELECT test_assert((SELECT count(*)=3 FROM schedule_exceptions),'no audit duplication');
SELECT 'Admin group exception, authorization, RLS, atomicity and financial preservation passed';