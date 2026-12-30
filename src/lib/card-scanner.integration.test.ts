// Every database command targets a disposable LOCAL PostgreSQL server, never Lovable Cloud.
import { execFile, execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { promisify } from "node:util";
import { beforeAll, describe, expect, it } from "vitest";
import { SCANNER_FINISHES, SCANNER_CONDITIONS } from "./card-scanner";
const env = { ...process.env, PGHOST: "127.0.0.1", PGPORT: "55443", PGUSER: "nobody", PGDATABASE: "postgres", PGPASSWORD: "", PGSSLMODE: "disable" };
const sql = (query: string) => execFileSync("psql",["-X","-qAt","-v","ON_ERROR_STOP=1","-c",query],{env,encoding:"utf8",stdio:["pipe","pipe","pipe"]}).trim();
const actor = "00000000-0000-4000-8000-000000000001";
const source = "00000000-0000-4000-8000-000000000003";
const row = (patch: Record<string,unknown> = {}) => ({ sourceId: source, name: "Ignored", number:"ignored",collection:"ignored",category:"Pokémon",image:"",quantity:2,defaults:{language:"Inglês",finish:"Foil",condition:"SP",price:50},...patch });
function call(rows: unknown[], id = crypto.randomUUID(), who = actor) { return sql(`select set_config('test.actor','${who}',false);select confirm_card_scanner_batch('${id}','${JSON.stringify(rows).replace(/'/g,"''")}'::jsonb);`).split("\n").at(-1) ?? ""; }
describe.skipIf(process.env["SCANNER_TEST_POSTGRES"] !== "1")("Scanner atomic local transactions", () => {
  beforeAll(() => {
    sql(`DROP SCHEMA IF EXISTS public CASCADE;CREATE SCHEMA public;DROP SCHEMA IF EXISTS auth CASCADE;CREATE SCHEMA auth; DO $$ BEGIN CREATE ROLE anon; EXCEPTION WHEN duplicate_object THEN NULL; END $$; DO $$ BEGIN CREATE ROLE authenticated; EXCEPTION WHEN duplicate_object THEN NULL; END $$; DO $$ BEGIN CREATE ROLE service_role; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
      CREATE TYPE app_role AS ENUM ('admin','user'); CREATE TYPE card_language AS ENUM ('Português','Inglês','Japonês');CREATE TYPE card_finish AS ENUM (${SCANNER_FINISHES.map(v => `'${v}'`).join(',')});CREATE TYPE card_condition AS ENUM (${SCANNER_CONDITIONS.map(v => `'${v}'`).join(',')});CREATE TYPE card_category AS ENUM ('Pokémon','Treinador','Energia');
      CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$SELECT nullif(current_setting('test.actor',true),'')::uuid$$;CREATE TABLE test_admins(id uuid PRIMARY KEY);INSERT INTO test_admins VALUES('${actor}');CREATE FUNCTION has_role(uuid,app_role) RETURNS boolean LANGUAGE sql AS $$SELECT EXISTS(SELECT 1 FROM test_admins WHERE id=$1)$$;
      CREATE TABLE cards(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),name text NOT NULL,card_number text NOT NULL,collection text NOT NULL,language card_language NOT NULL,finish card_finish NOT NULL,condition card_condition NOT NULL,stock integer NOT NULL DEFAULT 0,base_price_cents integer,image text NOT NULL DEFAULT '',category card_category NOT NULL,created_by uuid,trainer_subcategory text,pokemon_type text,illustrator_id uuid,liga_subcategory text,event_reserved integer DEFAULT 0);
      CREATE UNIQUE INDEX cards_unique_variant_key ON cards(name,collection,card_number,finish,language,condition,(COALESCE(liga_subcategory,'')));
      INSERT INTO cards(id,name,card_number,collection,language,finish,condition,stock,base_price_cents,category,event_reserved) VALUES('${source}','Pikachu','001/100','TEST','Português','Normal','NM',10,200,'Pokémon',2);`);
    sql(readFileSync("drizzle/migrations/0082_card_scanner_atomic_batches.sql","utf8"));
    sql(readFileSync("drizzle/migrations/0084_scanner_all_catalog_attributes.sql","utf8"));
    sql(readFileSync("drizzle/migrations/0085_scanner_explicit_batch_confirmation.sql","utf8"));
  });
  it("creates a variant from trusted catalog identity without modifying the original variant or reservations", () => { call([row()]); expect(sql(`select name||':'||card_number||':'||stock||':'||base_price_cents from cards where language='Inglês'`)).toBe("Pikachu:001/100:2:50"); expect(sql(`select stock||':'||base_price_cents||':'||event_reserved from cards where id='${source}'`)).toBe("10:200:2"); });
  it("sums repeated readings into one existing variant", () => { call([row(),row({quantity:3})]); expect(sql("select stock from cards where language='Inglês'")).toBe("7"); expect(sql("select count(*) from cards")).toBe("2"); });
  it("reuses the same batch once only and rejects a modified retry", () => { const id=crypto.randomUUID(); const a=call([row()],id); expect(call([row()],id)).toBe(a); expect(sql("select stock from cards where language='Inglês'")).toBe("9"); expect(() => call([row({quantity:3})],id)).toThrow(); });
  it("preserves the live price when the batch does not specify one", () => { call([row({defaults:{language:"Inglês",finish:"Foil",condition:"SP",price:null}})]); expect(sql("select base_price_cents from cards where language='Inglês'")).toBe("50"); });
  it("upserts a genuinely new card and does not duplicate it on another batch", () => { const r=row({sourceId:null,name:"Eevee",number:"002/100",collection:"TEST"});call([r]);call([r]);expect(sql("select count(*)||':'||max(stock) from cards where name='Eevee'")).toBe("1:4"); });
  it("rolls back the entire batch if a later line is invalid", () => { const before=sql("select sum(stock) from cards");expect(() => call([row(),row({quantity:0})])).toThrow();expect(sql("select sum(stock) from cards")).toBe(before); });
  it("rejects missing selected cards rather than silently skipping them", () => { expect(() => call([row({sourceId:crypto.randomUUID()})])).toThrow(); });
  it("prevents unauthenticated and non-admin writes", () => { expect(() => call([row()],crypto.randomUUID(),"00000000-0000-4000-8000-000000000099")).toThrow(); expect(() => sql("select confirm_card_scanner_batch(gen_random_uuid(),'[]')")).toThrow(); expect(sql("select has_function_privilege('anon','confirm_card_scanner_batch(uuid,jsonb)','execute')")).toBe("f"); });
  it("rechecks role on a retry after revocation", () => { const id=crypto.randomUUID();call([row()],id);sql("delete from test_admins");expect(() => call([row()],id)).toThrow();sql(`insert into test_admins values('${actor}')`); });
  it.each(SCANNER_FINISHES)("confirms catalog finish %s without duplicating a retry", (finish) => {
    const id = crypto.randomUUID();
    const before = Number(sql("select sum(stock) from cards"));
    const rows = [row({defaults:{language:"Japonês",finish,condition:"NM",price:null}})];
    expect(JSON.parse(call(rows,id)).units).toBe(2);
    call(rows,id);
    expect(Number(sql("select sum(stock) from cards"))).toBe(before + 2);
    expect(sql(`select count(*) from cards where language='Japonês' and finish='${finish}' and condition='NM'`)).toBe("1");
  });
  it.each(SCANNER_CONDITIONS)("confirms catalog condition %s", (condition) => {
    const before = Number(sql("select sum(stock) from cards"));
    expect(JSON.parse(call([row({defaults:{language:"Japonês",finish:"Masterball",condition,price:null}})])).units).toBe(2);
    expect(Number(sql("select sum(stock) from cards"))).toBe(before + 2);
    expect(sql(`select count(*) from cards where language='Japonês' and finish='Masterball' and condition='${condition}'`)).toBe("1");
  });
  it("still rejects unknown or missing catalog attributes atomically", () => {
    const before = sql("select sum(stock) from cards");
    for (const defaults of [
      {language:"Português",finish:"Inexistente",condition:"NM",price:null},
      {language:"Português",finish:"Normal",condition:"Inexistente",price:null},
      {language:"Português",finish:null,condition:"NM",price:null},
      {language:"Português",finish:"Normal",condition:null,price:null},
    ]) expect(() => call([row(),row({defaults})])).toThrow();
    expect(sql("select sum(stock) from cards")).toBe(before);
  });
  it("keeps Liga subtypes distinct", () => { sql(`update cards set liga_subcategory='Foil' where id='${source}'`);call([row()]);expect(sql("select count(*) from cards where name='Pikachu' and language='Inglês'")).toBe("2"); });
  it("serializes concurrent confirmations of the same batch without double stock", async () => {
    const id = crypto.randomUUID(); const before=Number(sql("select sum(stock) from cards"));
    const query=`select set_config('test.actor','${actor}',false);select confirm_card_scanner_batch('${id}','${JSON.stringify([row()])}'::jsonb);`;
    await Promise.all([1,2].map(() => promisify(execFile)("psql",["-X","-qAt","-v","ON_ERROR_STOP=1","-c",query],{env})));
    expect(Number(sql("select sum(stock) from cards"))).toBe(before+2);
  });
  it("sums independent concurrent batches targeting the same variant", async () => {
    const before=Number(sql("select sum(stock) from cards"));
    await Promise.all([1,2].map(() => promisify(execFile)("psql",["-X","-qAt","-v","ON_ERROR_STOP=1","-c",`select set_config('test.actor','${actor}',false);select confirm_card_scanner_batch('${crypto.randomUUID()}','${JSON.stringify([row({quantity:3})])}'::jsonb);`],{env})));
    expect(Number(sql("select sum(stock) from cards"))).toBe(before+6);
  });

});
