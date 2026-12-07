-- =====================================================================
-- Migração v1.8: Cotação Sevii (buscador de preços de cartas)
-- Rode uma vez no Lovable (migração). Pode rodar de novo sem estragar nada.
-- Não muda nenhuma tabela do site: só LÊ a tabela card_prices do site.
--
-- Como funciona:
--  * Só a loja/equipe consulta o preço na Liga Pokémon (pelo Firecrawl, que gasta créditos).
--  * Toda consulta fica guardada aqui com a data. Quando um cliente procura a mesma carta,
--    vê o preço que a Sevii encontrou e quando foi a consulta (sem gastar nada).
--  * A chave do Firecrawl fica numa tabela que só a loja/equipe lê.
-- =====================================================================

create table if not exists public.app_price_checks (
  id uuid primary key default gen_random_uuid(),
  card_name text not null,
  card_number text,            -- como na Liga: "223/197"
  collection text,
  language text,
  liga_url text,
  -- [{ "finish": "Normal", "min_cents": 1000, "avg_cents": 1500, "max_cents": 2500 }, ...]
  prices jsonb not null default '[]'::jsonb,
  checked_by uuid references auth.users on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists app_price_checks_name_idx on public.app_price_checks (lower(card_name));
create index if not exists app_price_checks_created_idx on public.app_price_checks (created_at desc);

alter table public.app_price_checks enable row level security;
drop policy if exists "cotacao: todos veem" on public.app_price_checks;
create policy "cotacao: todos veem" on public.app_price_checks for select using (true);
drop policy if exists "cotacao: loja registra" on public.app_price_checks;
create policy "cotacao: loja registra" on public.app_price_checks for insert to authenticated
  with check (public.app_is_admin() and checked_by = auth.uid());
drop policy if exists "cotacao: loja apaga" on public.app_price_checks;
create policy "cotacao: loja apaga" on public.app_price_checks for delete to authenticated using (public.app_is_admin());

grant select on public.app_price_checks to anon, authenticated;
grant insert, delete on public.app_price_checks to authenticated;

-- Chaves de serviços usadas só pela loja (ex.: Firecrawl). Clientes não conseguem ler.
create table if not exists public.app_staff_secrets (
  name text primary key,
  value text not null,
  updated_at timestamptz not null default now()
);
alter table public.app_staff_secrets enable row level security;
drop policy if exists "segredos: so a loja" on public.app_staff_secrets;
create policy "segredos: so a loja" on public.app_staff_secrets for all to authenticated
  using (public.app_is_admin()) with check (public.app_is_admin());
revoke all on public.app_staff_secrets from anon;
grant select, insert, update, delete on public.app_staff_secrets to authenticated;
