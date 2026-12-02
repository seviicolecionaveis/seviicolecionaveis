-- Disposable database only. Synthetic fixture changes below never run on the store.
SELECT test_assert(hand_delivery_fee_cents('{"city":"Aracaju","state":"SE","cep":"49010000"}')=1500,'Aracaju R$15');
SELECT test_assert(hand_delivery_fee_cents('{"city":"Barra dos Coqueiros","state":"SE"}')=2500,'Barra R$25');
SELECT test_assert(hand_delivery_fee_cents('{"city":"Nossa Senhora do Socorro","state":"SE","neighborhood":"Conjunto Marcos Freire I"}')=2500,'Marcos Freire 1 R$25');
SELECT test_assert(hand_delivery_fee_cents('{"city":"Nossa Senhora do Socorro","state":"SE","neighborhood":"Marcos Freire 2"}')=2500,'Marcos Freire 2 R$25');
SELECT test_assert(hand_delivery_fee_cents('{"city":"Nossa Senhora do Socorro","state":"SE","neighborhood":"Marcos Freire III"}') IS NULL,'Marcos Freire 3 excluded');
SELECT test_assert(hand_delivery_fee_cents('{"city":"Nossa Senhora do Socorro","state":"SE","neighborhood":"Taiçoca"}') IS NULL,'Other Socorro neighborhoods excluded');
SELECT test_assert(hand_delivery_fee_cents('{"city":"Nossa Senhora do Socorro","state":"SE"}') IS NULL,'Socorro needs explicit eligible neighborhood');
SELECT test_assert(hand_delivery_fee_cents('{"city":"Barra dos Coqueiros","state":"BA"}') IS NULL,'Wrong state excluded');
SELECT test_assert(hand_delivery_fee_cents('{"city":"Aracaju","state":"SE","cep":"49140000"}') IS NULL,'Mismatched Aracaju CEP excluded');
-- New fixture, unique order and group. Snapshot before Pix so untouched-order assertion is meaningful.
INSERT INTO orders SELECT '10000000-0000-0000-0000-000000000009',user_id,status,origin,total_cents,
 '30000000-0000-0000-0000-000000000009',99,true,
 fulfillment_data || '{"city":"Barra dos Coqueiros","cep":"49140000","group_shipping_cents":2500,"shipping_cost_cents":2500}'::jsonb,NULL,NULL
 FROM test_orders_before WHERE fulfillment_group_code=74;
CREATE TEMP TABLE metro_before AS SELECT * FROM orders;
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','20000000-0000-0000-0000-000000000001',false);
SELECT hub_prepare_group_pix('30000000-0000-0000-0000-000000000009');
SELECT hub_prepare_group_pix('30000000-0000-0000-0000-000000000009');
SELECT test_assert((SELECT count(*)=1 AND min(amount_cents)=2500 FROM hub_fee_payments WHERE group_id='30000000-0000-0000-0000-000000000009'),'New area R$25 once');
SELECT set_config('request.jwt.claim.sub','20000000-0000-0000-0000-000000000002',false);
SELECT test_denied($q$SELECT hub_prepare_group_pix('30000000-0000-0000-0000-000000000009')$q$);
RESET ROLE;
SET ROLE service_role;
SELECT test_denied($q$SELECT hub_save_group_pix(id,'250009',reference,15,'BRL','pix','fake','fake',now()+interval '10 minutes') FROM hub_fee_payments WHERE group_id='30000000-0000-0000-0000-000000000009'$q$,'22023');
SELECT hub_save_group_pix(id,'250009',reference,25,'BRL','pix','fake','fake',now()+interval '10 minutes') FROM hub_fee_payments WHERE group_id='30000000-0000-0000-0000-000000000009';
SELECT test_assert((hub_confirm_group_pix(id,'250009',reference,25,'BRL','pix','approved',now())->>'confirmed')::boolean,'R$25 valid confirmation') FROM hub_fee_payments WHERE group_id='30000000-0000-0000-0000-000000000009';
RESET ROLE;
SELECT test_assert(NOT EXISTS((TABLE orders EXCEPT TABLE metro_before) UNION ALL (TABLE metro_before EXCEPT TABLE orders)),'Metro Pix never changes orders');
SELECT 'Metro fee and existing Pix assertions passed';
