// Disposable PostgreSQL only; every connection explicitly targets localhost:55441.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { beforeAll, describe, it, expect } from "vitest";
const env = {
  ...process.env,
  PGHOST: "127.0.0.1",
  PGPORT: "55441",
  PGUSER: "nobody",
  PGDATABASE: "postgres",
  PGPASSWORD: "",
  PGSSLMODE: "disable",
};
function sql(s: string) {
  return execFileSync("psql", ["-X", "-qAt", "-v", "ON_ERROR_STOP=1", "-c", s], {
    env,
    encoding: "utf8",
    stdio: ["pipe", "pipe", "pipe"],
  }).trim();
}
const actor = "00000000-0000-4000-8000-000000000001";
const user = "00000000-0000-4000-8000-000000000002";
function create(n = 2) {
  return sql(
    `select public.quote_create('Teste','79999999999','hash-${crypto.randomUUID()}', '${JSON.stringify(Array.from({ length: n }, (_, i) => ({ card_id: `SM1S-${i}`, card_name: "Teste", set_id: "SM1S", set_name: "Sun", card_number: String(i), image_url: null, finish: "Foil", category: "Pokémon" })))}'::jsonb)`,
  );
}
function price(q: string, send = true) {
  sql(
    `select public.quote_price('${q}','${actor}',(select jsonb_agg(jsonb_build_object('id',id,'price_cents',499,'unavailable',false)) from quote_items where quote_id='${q}'),${send})`,
  );
}
function close(q: string, who = user, terms = "2026-12-28") {
  return sql(
    `select public.quote_checkout('${q}',(select token_hash from quote_access_links where quote_id='${q}' limit 1),'${who}',array(select id from quote_items where quote_id='${q}' order by id),'test@example.invalid','Teste','12345678909','${terms}')`,
  );
}
describe.skipIf(process.env["QUOTE_TEST_POSTGRES"] !== "1")(
  "Atomic quotation operations in disposable PostgreSQL",
  () => {
    beforeAll(() => {
      sql(`DROP SCHEMA IF EXISTS public CASCADE;CREATE SCHEMA public;DROP SCHEMA IF EXISTS auth CASCADE;DO $$ BEGIN IF NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='anon') THEN CREATE ROLE anon;CREATE ROLE authenticated;CREATE ROLE service_role; END IF; END $$;CREATE SCHEMA auth;CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$SELECT null::uuid$$;CREATE TYPE public.app_role AS ENUM ('admin','user');CREATE TYPE public.card_finish AS ENUM ('Normal','Foil');CREATE TYPE public.card_category AS ENUM ('Pokémon','Treinador','Energia');CREATE FUNCTION public.has_role(uuid,public.app_role) RETURNS boolean LANGUAGE sql AS $$SELECT $1='${actor}'::uuid$$;
 CREATE TABLE public.orders(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid,status text,origin text,shipping_method text,shipping_cost_cents integer,subtotal_cents integer,total_cents integer,recipient_name text,cpf text,phone text,email text,cep text,street text,number text,neighborhood text,city text,state text,notes text,payment_method text,stock_decremented boolean,stock_reservation_expires_at timestamptz);
 CREATE TABLE public.order_items(id uuid DEFAULT gen_random_uuid(),order_id uuid,card_id text,card_name text,card_image text,collection text,card_number text,finish text,language text,quantity integer,unit_price_cents integer);
 CREATE TABLE public.admin_notifications(kind text,title text,target_type text,target_id uuid,target_code text,customer_name text,dedupe_key text);`);
      sql(readFileSync("drizzle/migrations/0078_japanese_quote_requests.sql", "utf8"));
      sql(readFileSync("drizzle/migrations/0079_japanese_quote_order_checkout.sql", "utf8"));
    });

    it("creates a request, its items and one admin notification atomically", () => {
      const q = create();
      expect(
        sql(
          `select (select count(*) from quote_items where quote_id='${q}')||':'||(select count(*) from admin_notifications where target_id='${q}')`,
        ),
      ).toBe("2:1");
    });
    it("rejects an eleventh card without storing a request", () => {
      const before = sql("select count(*) from quotes");
      expect(() => create(11)).toThrow();
      expect(sql("select count(*) from quotes")).toBe(before);
    });
    it("restricts operations to the service role and admin reads to authenticated", () => {
      expect(
        sql(
          `select has_function_privilege('anon','public.quote_create(text,text,text,jsonb)','execute')`,
        ),
      ).toBe("f");
      expect(
        sql(
          `select has_function_privilege('authenticated','public.quote_checkout(uuid,text,uuid,uuid[],text,text,text,text)','execute')`,
        ),
      ).toBe("f");
      expect(
        sql(
          `select count(*) from pg_policies where tablename in ('quotes','quote_items') and cmd='SELECT' and roles='{authenticated}'`,
        ),
      ).toBe("2");
    });
    it("refuses pricing by a non-admin", () => {
      const q = create();
      expect(() => sql(`select quote_price('${q}','${user}','[]',false)`)).toThrow();
    });
    it("starts exactly 24h of validity and cannot reset it", () => {
      const q = create();
      price(q);
      expect(
        sql(`select extract(epoch from (expires_at-sent_at))::integer from quotes where id='${q}'`),
      ).toBe("86400");
      expect(() => price(q)).toThrow();
    });
    it("refuses checkout of an expired quote", () => {
      const q = create();
      price(q);
      sql(`update quotes set expires_at=now()-interval '1 second' where id='${q}'`);
      expect(() => close(q)).toThrow();
    });
    it("requires valid terms", () => {
      const q = create();
      price(q);
      expect(() => close(q, user, "placeholder")).toThrow();
    });
    it("rejects unavailable or foreign items", () => {
      const q = create();
      price(q);
      sql(`update quote_items set unavailable=true where quote_id='${q}'`);
      expect(() => close(q)).toThrow();
    });
    it("creates one order with trusted prices and no stock movement, reuses on retry", () => {
      const q = create();
      price(q);
      const o = close(q);
      expect(close(q)).toBe(o);
      expect(
        sql(`select total_cents||':'||stock_decremented||':'||origin from orders where id='${o}'`),
      ).toBe("998:true:quote");
      expect(
        sql(
          `select count(*) from order_items where order_id='${o}' and card_id like 'custom:quote:%' and unit_price_cents=499 and quantity=1`,
        ),
      ).toBe("2");
      expect(() => close(q, actor)).toThrow();
    });
    it("rejects a capability for another quote", () => {
      const q = create();
      price(q);
      expect(() =>
        sql(
          `select quote_select('${q}','wrong',array(select id from quote_items where quote_id='${q}'))`,
        ),
      ).toThrow();
    });
    it("freezes selections after checkout and marks paid only after the order pays", () => {
      const q = create();
      price(q);
      const o = close(q);
      expect(() => sql(`update quote_items set selected=false where quote_id='${q}'`)).toThrow();
      expect(sql(`select status from quotes where id='${q}'`)).toBe("quoted");
      sql(`update orders set status='paid' where id='${o}'`);
      expect(sql(`select status from quotes where id='${q}'`)).toBe("paid");
    });
  },
);
