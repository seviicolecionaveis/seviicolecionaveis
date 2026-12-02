CREATE ROLE anon;
CREATE ROLE authenticated;
CREATE ROLE service_role BYPASSRLS;
CREATE SCHEMA auth;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('request.jwt.claim.role',true),'') $$;
CREATE TABLE auth.users(id uuid PRIMARY KEY,deleted_at timestamptz,banned_until timestamptz);
CREATE TYPE public.app_role AS ENUM('admin','user');
CREATE TABLE public.user_roles(user_id uuid,role public.app_role);
CREATE FUNCTION public.has_role(uuid,public.app_role) RETURNS boolean LANGUAGE sql SECURITY DEFINER SET search_path=public AS $$ SELECT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=$1 AND role=$2) $$;
CREATE TABLE public.orders(id uuid PRIMARY KEY,user_id uuid,status text,origin text,total_cents integer,fulfillment_group_id uuid,fulfillment_group_code bigint,is_group_primary boolean,fulfillment_data jsonb,tracking_code text,tracking_url text);
GRANT USAGE ON SCHEMA auth,public TO anon,authenticated,service_role;
CREATE FUNCTION public.test_assert(p_ok boolean,p_rule text) RETURNS void LANGUAGE plpgsql AS $$ BEGIN IF p_ok IS DISTINCT FROM true THEN RAISE EXCEPTION 'Assertion failed: %',p_rule; END IF; END $$;
CREATE FUNCTION public.test_denied(p_sql text,p_code text DEFAULT '42501') RETURNS void LANGUAGE plpgsql AS $$ BEGIN
  BEGIN EXECUTE p_sql; EXCEPTION WHEN OTHERS THEN IF SQLSTATE=p_code THEN RETURN; ELSE RAISE; END IF; END;
  RAISE EXCEPTION 'Unexpectedly allowed: %',p_sql;
END $$;
INSERT INTO auth.users(id) VALUES
('20000000-0000-0000-0000-000000000001'),('20000000-0000-0000-0000-000000000002'),('20000000-0000-0000-0000-000000000003'),('20000000-0000-0000-0000-000000000004');
INSERT INTO public.user_roles VALUES('20000000-0000-0000-0000-000000000003','admin');
-- Two owners, same Thursday/time; orders and financial fields are immutable fixtures.
INSERT INTO public.orders
SELECT ('10000000-0000-0000-0000-00000000000'||i)::uuid,('20000000-0000-0000-0000-00000000000'||i)::uuid,'paid',CASE WHEN i=1 THEN 'auction' ELSE 'site' END,79999,
('30000000-0000-0000-0000-00000000000'||i)::uuid,73+i,true,
jsonb_build_object('shipping_method','arrange','schedule_kind','delivery','scheduled_at', '2030-01-03T22:00:00Z','city','Aracaju','state','SE','cep','49038260','street','Rua Fictícia','number','10','group_shipping_cents',1500,'shipping_cost_cents',1500,'hand_delivery_fee_status','pending'),NULL,NULL
FROM generate_series(1,2) i;
CREATE TABLE public.test_orders_before AS SELECT * FROM public.orders;