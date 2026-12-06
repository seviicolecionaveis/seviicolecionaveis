-- =====================================================================
-- Sevii Colecionáveis – App
-- Rode este arquivo no SQL Editor do Supabase (uma vez).
-- Todas as tabelas usam prefixo app_ para não colidir com as tabelas
-- que o site já tem (profiles, orders, cards...).
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------- Perfis ----------
create table if not exists public.app_profiles (
  id uuid primary key references auth.users on delete cascade,
  name text not null default '',
  trainer_name text not null default '',
  email text not null default '',
  phone text not null default '',
  cpf text,
  birth_date date,
  player_id text,
  address jsonb,
  show_whatsapp boolean not null default false,
  role text not null default 'player' check (role in ('player', 'admin', 'owner')),
  created_at timestamptz not null default now()
);
alter table public.app_profiles enable row level security;

create or replace function public.app_is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.app_profiles where id = auth.uid() and role in ('admin', 'owner'));
$$;

drop policy if exists "perfil: ver o proprio" on public.app_profiles;
create policy "perfil: ver o proprio" on public.app_profiles
  for select using (id = auth.uid() or public.app_is_admin());
drop policy if exists "perfil: editar o proprio" on public.app_profiles;
create policy "perfil: editar o proprio" on public.app_profiles
  for update using (id = auth.uid()) with check (id = auth.uid());

-- o usuário só pode alterar estas colunas (role e email ficam protegidos)
revoke update on public.app_profiles from authenticated, anon;
grant update (name, trainer_name, phone, cpf, birth_date, player_id, address, show_whatsapp)
  on public.app_profiles to authenticated;

-- cria o perfil automaticamente no cadastro, com os dados enviados pelo app
create or replace function public.app_handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare m jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
begin
  insert into public.app_profiles (id, email, name, trainer_name, phone, cpf, birth_date, player_id, address, show_whatsapp)
  values (
    new.id, new.email,
    coalesce(m->>'name', ''), coalesce(m->>'trainer_name', ''), coalesce(m->>'phone', ''),
    m->>'cpf', nullif(m->>'birth_date', '')::date, m->>'player_id',
    m->'address', coalesce((m->>'show_whatsapp')::boolean, false)
  ) on conflict (id) do nothing;
  return new;
exception when others then
  -- nunca bloqueia um cadastro (ex.: cadastro feito pelo site, no mesmo projeto)
  begin
    insert into public.app_profiles (id, email) values (new.id, new.email) on conflict (id) do nothing;
  exception when others then null;
  end;
  return new;
end $$;
drop trigger if exists app_on_auth_user_created on auth.users;
create trigger app_on_auth_user_created after insert on auth.users
  for each row execute function public.app_handle_new_user();

-- clientes que já tinham conta (ex.: cadastrados pelo site no mesmo projeto) ganham perfil no app
insert into public.app_profiles (id, email, name, trainer_name, phone)
select u.id, u.email,
  coalesce(u.raw_user_meta_data->>'name', u.raw_user_meta_data->>'full_name', ''),
  coalesce(nullif(u.raw_user_meta_data->>'trainer_name', ''), split_part(u.email, '@', 1)),
  coalesce(u.raw_user_meta_data->>'phone', '')
from auth.users u
on conflict (id) do nothing;

-- ---------- Produtos (estoque) ----------
create table if not exists public.app_products (
  id uuid primary key default gen_random_uuid(),
  kind text not null default 'carta' check (kind in ('carta', 'ima', 'acessorio', 'lacrado', 'videogame')),
  name text not null,
  image text,
  price_cents integer not null default 0 check (price_cents >= 0),
  stock integer not null default 0 check (stock >= 0),
  description text,
  collection text,
  number text,
  language text,
  finish text,
  condition text,
  card_type text,
  pokemon_type text,
  created_at timestamptz not null default now()
);
alter table public.app_products enable row level security;
drop policy if exists "produtos: todos veem" on public.app_products;
create policy "produtos: todos veem" on public.app_products for select using (true);
drop policy if exists "produtos: loja edita" on public.app_products;
create policy "produtos: loja edita" on public.app_products for all
  using (public.app_is_admin()) with check (public.app_is_admin());
-- pré-venda e reserva (v1.2)
alter table public.app_products add column if not exists preorder boolean not null default false;
alter table public.app_products add column if not exists release_date date;
alter table public.app_products add column if not exists reservable boolean not null default false;

-- O app lê o catálogo por esta view. Para usar o estoque do site,
-- rode também supabase/opcional_estoque_do_site.sql.
-- (colunas novas sempre no final da view)
create or replace view public.app_catalog as
  select id::text as id, kind, name, image, price_cents, stock, description, collection, number,
         language, finish, condition, card_type, pokemon_type, created_at, preorder, release_date, reservable
  from public.app_products;
grant select on public.app_catalog to anon, authenticated;

-- ---------- Pedidos ----------
create table if not exists public.app_orders (
  id uuid primary key default gen_random_uuid(),
  code text not null unique default ('SV' || upper(substr(md5(random()::text), 1, 5))),
  user_id uuid references auth.users on delete set null,
  customer_name text not null,
  customer_email text not null,
  customer_phone text not null,
  cpf text,
  items jsonb not null,
  subtotal_cents integer not null,
  shipping_cents integer not null,
  total_cents integer not null,
  delivery text not null check (delivery in ('retirada', 'entrega_local', 'correios')),
  payment text not null check (payment in ('pix', 'cartao', 'na_retirada')),
  address jsonb,
  notes text,
  status text not null default 'aguardando_pagamento' check (status in
    ('aguardando_pagamento', 'pago', 'separando', 'pronto_retirada', 'enviado', 'entregue', 'cancelado')),
  tracking_code text,
  created_at timestamptz not null default now()
);
alter table public.app_orders enable row level security;
drop policy if exists "pedidos: dono e loja veem" on public.app_orders;
create policy "pedidos: dono e loja veem" on public.app_orders
  for select using (user_id = auth.uid() or public.app_is_admin());
drop policy if exists "pedidos: loja atualiza" on public.app_orders;
create policy "pedidos: loja atualiza" on public.app_orders
  for update using (public.app_is_admin()) with check (public.app_is_admin());
-- não há policy de insert: pedidos só são criados pela função app_place_order

-- baixa de estoque de um item do catálogo (a versão "estoque do site" substitui esta função)
create or replace function public.app_take_stock(p_id text, p_qty integer)
returns jsonb language plpgsql security definer set search_path = public as $$
declare p public.app_products;
begin
  select * into p from public.app_products where id::text = p_id for update;
  if not found then raise exception 'Um item do carrinho não está mais disponível.'; end if;
  if p.stock < p_qty then raise exception 'Estoque insuficiente para "%" (disponível: %).', p.name, p.stock; end if;
  perform set_config('app.stock_reason', 'Venda pelo app', true);
  update public.app_products set stock = stock - p_qty where id = p.id;
  return jsonb_build_object('name', p.name, 'price_cents', p.price_cents, 'image', p.image, 'detail',
    case when p.kind = 'carta' then concat_ws(' • ', split_part(p.collection, ' - ', 1), '#' || p.number, p.language, p.finish, p.condition)
    else p.kind end,
    'preorder', coalesce(p.preorder, false) and public.app_setting_on('preorders'));
end $$;

create or replace function public.app_return_stock(p_id text, p_qty integer)
returns void language plpgsql security definer set search_path = public as $$
begin
  update public.app_products set stock = stock + p_qty where id::text = p_id;
end $$;

create or replace function public.app_place_order(
  p_items jsonb, p_delivery text, p_payment text, p_address jsonb, p_notes text
) returns public.app_orders
language plpgsql security definer set search_path = public as $$
declare
  prof public.app_profiles;
  it jsonb;
  info jsonb;
  qty integer;
  lines jsonb := '[]'::jsonb;
  subtotal integer := 0;
  shipping integer := 0;
  result public.app_orders;
begin
  select * into prof from public.app_profiles where id = auth.uid();
  if not found then raise exception 'Entre na sua conta para continuar.'; end if;
  if jsonb_array_length(coalesce(p_items, '[]'::jsonb)) = 0 then raise exception 'Seu carrinho está vazio.'; end if;
  for it in select * from jsonb_array_elements(p_items) loop
    qty := greatest((it->>'qty')::integer, 1);
    info := public.app_take_stock(it->>'productId', qty);
    subtotal := subtotal + (info->>'price_cents')::integer * qty;
    lines := lines || jsonb_build_object(
      'productId', it->>'productId', 'name', info->>'name', 'detail', info->>'detail',
      'image', info->>'image', 'priceCents', (info->>'price_cents')::integer, 'qty', qty,
      'preorder', coalesce((info->>'preorder')::boolean, false));
  end loop;
  -- mesma tabela de frete de src/lib/constants.ts
  if p_delivery <> 'retirada' and subtotal < 30000 then
    shipping := case p_delivery when 'entrega_local' then 1000 when 'correios' then 2500 else 0 end;
  end if;
  insert into public.app_orders (user_id, customer_name, customer_email, customer_phone, cpf, items,
    subtotal_cents, shipping_cents, total_cents, delivery, payment, address, notes, status)
  values (prof.id, prof.name, prof.email, prof.phone, prof.cpf, lines, subtotal, shipping, subtotal + shipping,
    p_delivery, p_payment, case when p_delivery = 'retirada' then null else p_address end, p_notes,
    case when p_payment = 'na_retirada' then 'separando' else 'aguardando_pagamento' end)
  returning * into result;
  return result;
end $$;
grant execute on function public.app_place_order(jsonb, text, text, jsonb, text) to authenticated;
revoke execute on function public.app_take_stock(text, integer) from anon, authenticated, public;
revoke execute on function public.app_return_stock(text, integer) from anon, authenticated, public;

-- cancelar um pedido devolve o estoque
create or replace function public.app_on_order_cancel() returns trigger
language plpgsql security definer set search_path = public as $$
declare it jsonb;
begin
  if new.status = 'cancelado' and old.status <> 'cancelado' then
    perform set_config('app.stock_reason', 'Cancelamento ' || new.code, true);
    for it in select * from jsonb_array_elements(new.items) loop
      perform public.app_return_stock(it->>'productId', (it->>'qty')::integer);
    end loop;
  end if;
  return new;
end $$;
drop trigger if exists app_order_cancel on public.app_orders;
create trigger app_order_cancel after update on public.app_orders
  for each row execute function public.app_on_order_cancel();

-- ---------- Trocas (want / have) ----------
create table if not exists public.app_trade_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  list text not null check (list in ('want', 'have')),
  game text not null default 'Pokémon',
  name text not null,
  collection text,
  number text,
  language text,
  condition text,
  finish text,
  quantity integer not null default 1 check (quantity > 0),
  photo text,
  notes text,
  created_at timestamptz not null default now()
);
alter table public.app_trade_items enable row level security;
drop policy if exists "trocas: todos veem" on public.app_trade_items;
create policy "trocas: todos veem" on public.app_trade_items for select using (true);
drop policy if exists "trocas: dono cria" on public.app_trade_items;
create policy "trocas: dono cria" on public.app_trade_items for insert with check (user_id = auth.uid());
drop policy if exists "trocas: dono edita" on public.app_trade_items;
create policy "trocas: dono edita" on public.app_trade_items for update using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "trocas: dono ou loja apaga" on public.app_trade_items;
create policy "trocas: dono ou loja apaga" on public.app_trade_items for delete using (user_id = auth.uid() or public.app_is_admin());
create index if not exists app_trade_items_name_idx on public.app_trade_items (lower(name));

-- fotos das cartas
drop policy if exists "fotos: dono envia" on storage.objects;
create policy "fotos: dono envia" on storage.objects for insert to authenticated
  with check (bucket_id = 'trade-photos' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "fotos: dono apaga" on storage.objects;
create policy "fotos: dono apaga" on storage.objects for delete to authenticated
  using (bucket_id = 'trade-photos' and (storage.foldername(name))[1] = auth.uid()::text);

-- ---------- Torneios ----------
create table if not exists public.app_tournaments (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text,
  game_format text not null default 'Standard',
  structure text not null default 'suico' check (structure in ('eliminacao', 'suico')),
  swiss_rounds integer,
  date timestamptz not null,
  location text not null default '',
  max_players integer not null default 32,
  entry_fee_cents integer not null default 0,
  prizes text,
  status text not null default 'inscricoes' check (status in ('inscricoes', 'em_andamento', 'finalizado', 'cancelado')),
  rounds jsonb not null default '[]'::jsonb,
  podium jsonb not null default '[]'::jsonb,
  display jsonb not null default '{"showPodium":true,"podiumSize":3,"showBracket":true,"showParticipants":true,"showDecks":false,"showPrizes":true,"showStandings":true}'::jsonb,
  created_at timestamptz not null default now()
);
alter table public.app_tournaments enable row level security;
drop policy if exists "torneios: todos veem" on public.app_tournaments;
create policy "torneios: todos veem" on public.app_tournaments for select using (true);
drop policy if exists "torneios: loja edita" on public.app_tournaments;
create policy "torneios: loja edita" on public.app_tournaments for all
  using (public.app_is_admin()) with check (public.app_is_admin());

create table if not exists public.app_registrations (
  id uuid primary key default gen_random_uuid(),
  tournament_id uuid not null references public.app_tournaments on delete cascade,
  user_id uuid references auth.users on delete set null, -- nulo = inscrição feita no balcão
  player_name text not null,
  deck text,
  created_at timestamptz not null default now(),
  unique (tournament_id, user_id)
);
alter table public.app_registrations enable row level security;
drop policy if exists "inscricoes: todos veem" on public.app_registrations;
create policy "inscricoes: todos veem" on public.app_registrations for select using (true);
drop policy if exists "inscricoes: loja gerencia" on public.app_registrations;
create policy "inscricoes: loja gerencia" on public.app_registrations for all
  using (public.app_is_admin()) with check (public.app_is_admin());
drop policy if exists "inscricoes: jogador cancela" on public.app_registrations;
create policy "inscricoes: jogador cancela" on public.app_registrations for delete using (
  user_id = auth.uid() and exists (select 1 from public.app_tournaments t where t.id = tournament_id and t.status = 'inscricoes'));

create or replace function public.app_register_tournament(p_tournament uuid, p_deck text)
returns public.app_registrations language plpgsql security definer set search_path = public as $$
declare t public.app_tournaments; prof public.app_profiles; total integer; r public.app_registrations;
begin
  select * into prof from public.app_profiles where id = auth.uid();
  if not found then raise exception 'Entre na sua conta para continuar.'; end if;
  select * into t from public.app_tournaments where id = p_tournament for update;
  if not found then raise exception 'Torneio não encontrado.'; end if;
  if t.status <> 'inscricoes' then raise exception 'As inscrições deste torneio estão encerradas.'; end if;
  if exists (select 1 from public.app_registrations where tournament_id = t.id and user_id = prof.id) then
    raise exception 'Você já está inscrito.'; end if;
  select count(*) into total from public.app_registrations where tournament_id = t.id;
  if total >= t.max_players then raise exception 'Torneio lotado.'; end if;
  insert into public.app_registrations (tournament_id, user_id, player_name, deck)
    values (t.id, prof.id, coalesce(nullif(prof.trainer_name, ''), prof.name), nullif(p_deck, ''))
    returning * into r;
  return r;
end $$;
grant execute on function public.app_register_tournament(uuid, text) to authenticated;

-- =====================================================================
-- Perfil público, amigos, fichários e conquistas
-- =====================================================================

alter table public.app_profiles add column if not exists friend_code text;
alter table public.app_profiles add column if not exists avatar text;
alter table public.app_profiles add column if not exists bio text;
alter table public.app_profiles add column if not exists visibility text not null default 'public';
alter table public.app_profiles add column if not exists featured_badges jsonb not null default '[]'::jsonb;
alter table public.app_profiles add column if not exists favorite_wants jsonb not null default '[]'::jsonb;

create or replace function public.app_new_friend_code() returns text language sql volatile as $$
  select lpad((floor(random() * 10000))::int::text, 4, '0') || '-' ||
         lpad((floor(random() * 10000))::int::text, 4, '0') || '-' ||
         lpad((floor(random() * 10000))::int::text, 4, '0');
$$;
update public.app_profiles set friend_code = public.app_new_friend_code() where friend_code is null;
alter table public.app_profiles alter column friend_code set default public.app_new_friend_code();
create unique index if not exists app_profiles_friend_code_idx on public.app_profiles (friend_code);

grant update (avatar, bio, visibility, featured_badges, favorite_wants) on public.app_profiles to authenticated;

-- dados públicos do treinador (colunas novas sempre no final da view)
create or replace view public.app_public_trainers as
  select id, trainer_name, address->>'city' as city, address->>'state' as state,
         case when show_whatsapp then phone end as whatsapp,
         avatar, friend_code, bio, visibility, featured_badges, favorite_wants, created_at
  from public.app_profiles;
grant select on public.app_public_trainers to anon, authenticated;

-- amizades
create table if not exists public.app_friendships (
  id uuid primary key default gen_random_uuid(),
  requester uuid not null default auth.uid() references auth.users on delete cascade,
  addressee uuid not null references auth.users on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted')),
  created_at timestamptz not null default now(),
  unique (requester, addressee),
  check (requester <> addressee)
);
alter table public.app_friendships enable row level security;
drop policy if exists "amizade: envolvidos veem" on public.app_friendships;
create policy "amizade: envolvidos veem" on public.app_friendships
  for select using (auth.uid() in (requester, addressee));
drop policy if exists "amizade: pedir" on public.app_friendships;
create policy "amizade: pedir" on public.app_friendships
  for insert with check (requester = auth.uid() and status = 'pending');
drop policy if exists "amizade: aceitar" on public.app_friendships;
create policy "amizade: aceitar" on public.app_friendships
  for update using (addressee = auth.uid()) with check (addressee = auth.uid());
drop policy if exists "amizade: desfazer" on public.app_friendships;
create policy "amizade: desfazer" on public.app_friendships
  for delete using (auth.uid() in (requester, addressee));

create or replace function public.app_can_see(p_owner uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select p_owner = auth.uid()
      or exists (select 1 from public.app_profiles where id = p_owner and visibility = 'public')
      or exists (select 1 from public.app_friendships f where f.status = 'accepted'
                 and ((f.requester = auth.uid() and f.addressee = p_owner) or (f.addressee = auth.uid() and f.requester = p_owner)));
$$;

-- fichários (álbuns com fotos das cartas)
create table if not exists public.app_binders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  name text not null,
  items jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);
alter table public.app_binders enable row level security;
drop policy if exists "fichario: ver" on public.app_binders;
create policy "fichario: ver" on public.app_binders for select using (public.app_can_see(user_id));
drop policy if exists "fichario: dono cria" on public.app_binders;
create policy "fichario: dono cria" on public.app_binders for insert with check (user_id = auth.uid());
drop policy if exists "fichario: dono edita" on public.app_binders;
create policy "fichario: dono edita" on public.app_binders for update using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "fichario: dono apaga" on public.app_binders;
create policy "fichario: dono apaga" on public.app_binders for delete using (user_id = auth.uid());

-- emblemas especiais concedidos pela loja
create table if not exists public.app_badges (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  title text not null,
  description text,
  icon text not null default 'star-four-points',
  color text not null default '#f9c718',
  created_at timestamptz not null default now()
);
alter table public.app_badges enable row level security;
drop policy if exists "emblemas: todos veem" on public.app_badges;
create policy "emblemas: todos veem" on public.app_badges for select using (true);
drop policy if exists "emblemas: loja concede" on public.app_badges;
create policy "emblemas: loja concede" on public.app_badges for all
  using (public.app_is_admin()) with check (public.app_is_admin());

-- números para as conquistas (sem expor pedidos de ninguém)
create or replace function public.app_trainer_stats(p_user uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  with places as (
    select (e->>'place')::int as place
    from public.app_tournaments t
    cross join lateral jsonb_array_elements(t.podium) e
    join public.app_registrations r on r.id::text = e->>'registrationId'
    where r.user_id = p_user and t.status = 'finalizado'
  )
  select jsonb_build_object(
    'purchases', (select count(*) from public.app_orders where user_id = p_user and status not in ('cancelado', 'aguardando_pagamento')),
    'tournaments', (select count(*) from public.app_registrations r join public.app_tournaments t on t.id = r.tournament_id
                    where r.user_id = p_user and t.status = 'finalizado'),
    'wins', (select count(*) from places where place = 1),
    'podiums', (select count(*) from places where place <= 3),
    'binderCards', (select coalesce(sum(jsonb_array_length(items)), 0) from public.app_binders where user_id = p_user),
    'tradeItems', (select count(*) from public.app_trade_items where user_id = p_user),
    'friends', (select count(*) from public.app_friendships where status = 'accepted' and p_user in (requester, addressee))
  );
$$;
grant execute on function public.app_trainer_stats(uuid) to anon, authenticated;

-- =====================================================================
-- Versão 1.2: conta da loja e equipe, configurações, notificações, ranking,
-- pré-venda, reservas, venda para a loja, avaliações de troca, estoque e
-- exclusão de conta.
-- =====================================================================

-- ---------- Papéis: owner = conta principal da loja; admin = equipe ----------
alter table public.app_profiles drop constraint if exists app_profiles_role_check;
alter table public.app_profiles add constraint app_profiles_role_check check (role in ('player', 'admin', 'owner'));

create or replace function public.app_is_owner() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.app_profiles where id = auth.uid() and role = 'owner');
$$;

-- ---------- Configurações da loja (uma linha só) ----------
create table if not exists public.app_store_config (
  id integer primary key default 1 check (id = 1),
  data jsonb not null default '{}'::jsonb
);
insert into public.app_store_config (id) values (1) on conflict (id) do nothing;
alter table public.app_store_config enable row level security;
drop policy if exists "config: todos veem" on public.app_store_config;
create policy "config: todos veem" on public.app_store_config for select using (true);
drop policy if exists "config: loja edita" on public.app_store_config;
create policy "config: loja edita" on public.app_store_config for update using (public.app_is_owner()) with check (public.app_is_owner());

create or replace function public.app_setting_on(p_key text) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select (data->>p_key)::boolean from public.app_store_config where id = 1), false);
$$;

-- ---------- Notificações (no app e push no celular) ----------
create table if not exists public.app_notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  title text not null,
  body text not null default '',
  link text,
  read boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists app_notifications_user_idx on public.app_notifications (user_id, created_at desc);
alter table public.app_notifications enable row level security;
drop policy if exists "notif: dono ve" on public.app_notifications;
create policy "notif: dono ve" on public.app_notifications for select using (user_id = auth.uid());
drop policy if exists "notif: dono marca lida" on public.app_notifications;
create policy "notif: dono marca lida" on public.app_notifications for update using (user_id = auth.uid()) with check (user_id = auth.uid());

create table if not exists public.app_push_tokens (
  token text primary key,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.app_push_tokens enable row level security;
drop policy if exists "push: dono" on public.app_push_tokens;
create policy "push: dono" on public.app_push_tokens for all using (user_id = auth.uid()) with check (user_id = auth.uid());

create or replace function public.app_notify(p_user uuid, p_title text, p_body text, p_link text)
returns void language sql security definer set search_path = public as $$
  insert into public.app_notifications (user_id, title, body, link)
  select p_user, p_title, coalesce(p_body, ''), p_link where p_user is not null;
$$;
create or replace function public.app_notify_staff(p_title text, p_body text, p_link text)
returns void language sql security definer set search_path = public as $$
  insert into public.app_notifications (user_id, title, body, link)
  select id, p_title, coalesce(p_body, ''), p_link from public.app_profiles where role in ('admin', 'owner');
$$;
revoke execute on function public.app_notify(uuid, text, text, text) from anon, authenticated, public;
revoke execute on function public.app_notify_staff(text, text, text) from anon, authenticated, public;

-- Push: envia para o serviço de push da Expo usando a extensão pg_net (se disponível)
do $$ begin
  create extension if not exists pg_net;
exception when others then
  raise notice 'pg_net indisponível: as notificações ficam só dentro do app.';
end $$;

create or replace function public.app_send_push() returns trigger
language plpgsql security definer set search_path = public as $$
declare msgs jsonb;
begin
  select jsonb_agg(jsonb_build_object('to', token, 'title', new.title, 'body', new.body, 'sound', 'default',
                                      'channelId', 'default', 'data', jsonb_build_object('link', new.link)))
    into msgs from public.app_push_tokens where user_id = new.user_id;
  if msgs is not null then
    begin
      perform net.http_post(url := 'https://exp.host/--/api/v2/push/send', body := msgs,
                            headers := '{"Content-Type": "application/json"}'::jsonb);
    exception when others then null; -- sem pg_net: fica só no app
    end;
  end if;
  return new;
end $$;
drop trigger if exists app_notification_push on public.app_notifications;
create trigger app_notification_push after insert on public.app_notifications
  for each row execute function public.app_send_push();

-- avisos automáticos
create or replace function public.app_on_friendship() returns trigger
language plpgsql security definer set search_path = public as $$
declare who text;
begin
  if tg_op = 'INSERT' then
    select trainer_name into who from public.app_profiles where id = new.requester;
    perform public.app_notify(new.addressee, 'Novo pedido de amizade', who || ' quer ser seu amigo.', '/amigos');
  elsif new.status = 'accepted' and old.status <> 'accepted' then
    select trainer_name into who from public.app_profiles where id = new.addressee;
    perform public.app_notify(new.requester, 'Pedido de amizade aceito', who || ' agora é seu amigo!', '/treinador/' || new.addressee);
  end if;
  return new;
end $$;
drop trigger if exists app_friendship_notify on public.app_friendships;
create trigger app_friendship_notify after insert or update on public.app_friendships
  for each row execute function public.app_on_friendship();

create or replace function public.app_on_order() returns trigger
language plpgsql security definer set search_path = public as $$
declare st text;
begin
  if tg_op = 'INSERT' then
    perform public.app_notify_staff('Novo pedido ' || new.code, new.customer_name || ' • ' || jsonb_array_length(new.items) || ' item(ns)', '/admin/pedidos');
  elsif new.status <> old.status then
    st := case new.status when 'aguardando_pagamento' then 'Aguardando pagamento' when 'pago' then 'Pago'
      when 'separando' then 'Separando' when 'pronto_retirada' then 'Pronto para retirada' when 'enviado' then 'Enviado'
      when 'entregue' then 'Entregue' else 'Cancelado' end;
    perform public.app_notify(new.user_id, 'Pedido ' || new.code || ' atualizado', 'Novo status: ' || st, '/pedidos');
  elsif coalesce(new.tracking_code, '') <> coalesce(old.tracking_code, '') and new.tracking_code is not null then
    perform public.app_notify(new.user_id, 'Pedido ' || new.code || ' enviado', 'Código de rastreio: ' || new.tracking_code, '/pedidos');
  end if;
  return new;
end $$;
drop trigger if exists app_order_notify on public.app_orders;
create trigger app_order_notify after insert or update on public.app_orders
  for each row execute function public.app_on_order();

create or replace function public.app_on_trade_item() returns trigger
language plpgsql security definer set search_path = public as $$
declare who text;
begin
  if new.list = 'have' then
    select trainer_name into who from public.app_profiles where id = new.user_id;
    insert into public.app_notifications (user_id, title, body, link)
    select distinct w.user_id, 'Alguém tem a carta que você procura!', who || ' está passando ' || new.name || '.', '/troca/' || new.id
    from public.app_trade_items w
    where w.list = 'want' and w.user_id <> new.user_id and lower(trim(w.name)) = lower(trim(new.name));
  end if;
  return new;
end $$;
drop trigger if exists app_trade_item_notify on public.app_trade_items;
create trigger app_trade_item_notify after insert on public.app_trade_items
  for each row execute function public.app_on_trade_item();

create or replace function public.app_on_tournament() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'inscricoes' and (tg_op = 'INSERT' or old.status <> 'inscricoes') then
    insert into public.app_notifications (user_id, title, body, link)
    select id, 'Inscrições abertas! 🏆', new.name, '/torneio/' || new.id from public.app_profiles;
  end if;
  return new;
end $$;
drop trigger if exists app_tournament_notify on public.app_tournaments;
create trigger app_tournament_notify after insert or update of status on public.app_tournaments
  for each row execute function public.app_on_tournament();

create or replace function public.app_on_badge() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform public.app_notify(new.user_id, 'Você ganhou um emblema! 🏅', 'A loja te deu o emblema "' || new.title || '". Mostre no seu perfil!', '/perfil-publico');
  return new;
end $$;
drop trigger if exists app_badge_notify on public.app_badges;
create trigger app_badge_notify after insert on public.app_badges
  for each row execute function public.app_on_badge();

-- ---------- Ranking: divisão por idade na inscrição ----------
alter table public.app_registrations add column if not exists division text check (division in ('junior', 'senior', 'master'));
alter table public.app_tournaments add column if not exists ranking boolean not null default true;

create or replace function public.app_division(p_birth date, p_event timestamptz) returns text
language sql immutable as $$
  select case when p_birth is null then null
    when extract(year from p_birth) >= (extract(year from p_event) + case when extract(month from p_event) >= 7 then 1 else 0 end) - 12 then 'junior'
    when extract(year from p_birth) >= (extract(year from p_event) + case when extract(month from p_event) >= 7 then 1 else 0 end) - 16 then 'senior'
    else 'master' end;
$$;

create or replace function public.app_register_tournament(p_tournament uuid, p_deck text)
returns public.app_registrations language plpgsql security definer set search_path = public as $$
declare t public.app_tournaments; prof public.app_profiles; total integer; r public.app_registrations;
begin
  select * into prof from public.app_profiles where id = auth.uid();
  if not found then raise exception 'Entre na sua conta para continuar.'; end if;
  select * into t from public.app_tournaments where id = p_tournament for update;
  if not found then raise exception 'Torneio não encontrado.'; end if;
  if t.status <> 'inscricoes' then raise exception 'As inscrições deste torneio estão encerradas.'; end if;
  if exists (select 1 from public.app_registrations where tournament_id = t.id and user_id = prof.id) then
    raise exception 'Você já está inscrito.'; end if;
  select count(*) into total from public.app_registrations where tournament_id = t.id;
  if total >= t.max_players then raise exception 'Torneio lotado.'; end if;
  insert into public.app_registrations (tournament_id, user_id, player_name, deck, division)
    values (t.id, prof.id, coalesce(nullif(prof.trainer_name, ''), prof.name), nullif(p_deck, ''), public.app_division(prof.birth_date, t.date))
    returning * into r;
  return r;
end $$;

-- ---------- Pré-venda e reservas ----------
-- pré-venda lançada: avisa quem comprou
create or replace function public.app_on_product_launch() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if old.preorder and not new.preorder then
    insert into public.app_notifications (user_id, title, body, link)
    select distinct o.user_id, 'Chegou sua pré-venda! 🎉', new.name || ' foi lançado. Já estamos separando seu pedido.', '/pedidos'
    from public.app_orders o
    where o.user_id is not null and o.status <> 'cancelado'
      and exists (select 1 from jsonb_array_elements(o.items) it where it->>'productId' = new.id::text);
  end if;
  return new;
end $$;
drop trigger if exists app_product_launch on public.app_products;
create trigger app_product_launch after update of preorder on public.app_products
  for each row execute function public.app_on_product_launch();

create table if not exists public.app_reservations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  customer_name text not null,
  customer_phone text not null default '',
  product_id text not null,
  product_name text not null,
  image text,
  price_cents integer not null,
  qty integer not null check (qty > 0),
  status text not null default 'ativa' check (status in ('ativa', 'retirada', 'cancelada', 'expirada')),
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
alter table public.app_reservations enable row level security;
drop policy if exists "reservas: dono e loja veem" on public.app_reservations;
create policy "reservas: dono e loja veem" on public.app_reservations for select using (user_id = auth.uid() or public.app_is_admin());
-- criação e mudanças só pelas funções abaixo

create or replace function public.app_expire_reservations() returns void
language plpgsql security definer set search_path = public as $$
declare r public.app_reservations;
begin
  for r in select * from public.app_reservations where status = 'ativa' and expires_at < now() for update loop
    update public.app_reservations set status = 'expirada' where id = r.id;
    perform set_config('app.stock_reason', 'Reserva expirada', true);
    perform public.app_return_stock(r.product_id, r.qty);
  end loop;
end $$;
grant execute on function public.app_expire_reservations() to authenticated;

create or replace function public.app_reserve(p_product text, p_qty integer)
returns public.app_reservations language plpgsql security definer set search_path = public as $$
declare prof public.app_profiles; p public.app_products; r public.app_reservations; days integer;
begin
  select * into prof from public.app_profiles where id = auth.uid();
  if not found then raise exception 'Entre na sua conta para continuar.'; end if;
  if not public.app_setting_on('reservations') then raise exception 'A loja não está aceitando reservas no momento.'; end if;
  select * into p from public.app_products where id::text = p_product for update;
  if not found or not p.reservable then raise exception 'Este produto não pode ser reservado.'; end if;
  if p.stock < p_qty then raise exception 'Estoque insuficiente (disponível: %).', p.stock; end if;
  perform set_config('app.stock_reason', 'Reserva', true);
  update public.app_products set stock = stock - p_qty where id = p.id;
  select coalesce((data->>'reservationDays')::int, 3) into days from public.app_store_config where id = 1;
  insert into public.app_reservations (user_id, customer_name, customer_phone, product_id, product_name, image, price_cents, qty, expires_at)
    values (prof.id, prof.name, prof.phone, p_product, p.name, p.image, p.price_cents, greatest(p_qty, 1), now() + make_interval(days => coalesce(days, 3)))
    returning * into r;
  perform public.app_notify_staff('Nova reserva', prof.trainer_name || ' reservou ' || r.qty || 'x ' || p.name, '/admin/reservas');
  return r;
end $$;
grant execute on function public.app_reserve(text, integer) to authenticated;

create or replace function public.app_update_reservation(p_id uuid, p_status text)
returns void language plpgsql security definer set search_path = public as $$
declare r public.app_reservations; staff boolean := public.app_is_admin(); who text;
begin
  select * into r from public.app_reservations where id = p_id for update;
  if not found then raise exception 'Reserva não encontrada.'; end if;
  if not staff and (r.user_id <> auth.uid() or p_status <> 'cancelada') then raise exception 'Você só pode cancelar a sua reserva.'; end if;
  if r.status <> 'ativa' then raise exception 'Esta reserva já foi encerrada.'; end if;
  if p_status not in ('retirada', 'cancelada') then raise exception 'Status inválido.'; end if;
  update public.app_reservations set status = p_status where id = r.id;
  if p_status = 'cancelada' then
    perform set_config('app.stock_reason', 'Reserva cancelada', true);
    perform public.app_return_stock(r.product_id, r.qty);
  end if;
  if staff and r.user_id <> auth.uid() then
    perform public.app_notify(r.user_id, 'Reserva atualizada', r.product_name || ': ' ||
      case when p_status = 'retirada' then 'retirada na loja. Obrigado!' else 'reserva cancelada pela loja.' end, '/reservas');
  else
    select trainer_name into who from public.app_profiles where id = auth.uid();
    perform public.app_notify_staff('Reserva cancelada', who || ' cancelou a reserva de ' || r.product_name, '/admin/reservas');
  end if;
end $$;
grant execute on function public.app_update_reservation(uuid, text) to authenticated;

-- ---------- Vender para a loja (só o vendedor e a loja veem) ----------
create table if not exists public.app_buy_offers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  seller_name text not null default '',
  seller_phone text not null default '',
  items jsonb not null,
  notes text,
  status text not null default 'enviada' check (status in ('enviada', 'em_analise', 'proposta', 'aceita', 'recusada', 'concluida', 'cancelada')),
  offer_cash_cents integer,
  offer_credit_cents integer,
  store_notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.app_buy_offers enable row level security;
drop policy if exists "venda: dono e loja veem" on public.app_buy_offers;
create policy "venda: dono e loja veem" on public.app_buy_offers for select using (user_id = auth.uid() or public.app_is_admin());
drop policy if exists "venda: dono cria" on public.app_buy_offers;
create policy "venda: dono cria" on public.app_buy_offers for insert
  with check (user_id = auth.uid() and status = 'enviada' and public.app_setting_on('buyOffers'));
drop policy if exists "venda: loja responde" on public.app_buy_offers;
create policy "venda: loja responde" on public.app_buy_offers for update using (public.app_is_admin()) with check (public.app_is_admin());

create or replace function public.app_on_buy_offer() returns trigger
language plpgsql security definer set search_path = public as $$
declare prof public.app_profiles; st text;
begin
  if tg_op = 'INSERT' then
    select * into prof from public.app_profiles where id = new.user_id;
    new.seller_name := prof.name;
    new.seller_phone := prof.phone;
    new.offer_cash_cents := null; new.offer_credit_cents := null; new.store_notes := null;
    perform public.app_notify_staff('Nova oferta de venda', prof.trainer_name || ' quer vender cartas para a loja', '/venda/' || new.id);
  else
    new.updated_at := now();
    if new.status <> old.status then
      st := case new.status when 'em_analise' then 'Em análise' when 'proposta' then 'Proposta da loja' when 'aceita' then 'Proposta aceita'
        when 'recusada' then 'Recusada' when 'concluida' then 'Concluída' when 'cancelada' then 'Cancelada' else 'Enviada' end;
      if auth.uid() = new.user_id then
        perform public.app_notify_staff('Oferta de venda: ' || st, new.seller_name || ' respondeu à proposta.', '/venda/' || new.id);
      else
        perform public.app_notify(new.user_id,
          case when new.status = 'proposta' then 'A loja fez uma proposta pelas suas cartas!' else 'Sua oferta de venda foi atualizada' end,
          'Status: ' || st, '/venda/' || new.id);
      end if;
    end if;
  end if;
  return new;
end $$;
drop trigger if exists app_buy_offer_trg on public.app_buy_offers;
create trigger app_buy_offer_trg before insert or update on public.app_buy_offers
  for each row execute function public.app_on_buy_offer();

create or replace function public.app_decide_buy_offer(p_id uuid, p_status text)
returns void language plpgsql security definer set search_path = public as $$
declare o public.app_buy_offers;
begin
  select * into o from public.app_buy_offers where id = p_id and user_id = auth.uid() for update;
  if not found then raise exception 'Oferta não encontrada.'; end if;
  if p_status not in ('aceita', 'recusada', 'cancelada') then raise exception 'Status inválido.'; end if;
  if p_status <> 'cancelada' and o.status <> 'proposta' then raise exception 'A loja ainda não fez uma proposta.'; end if;
  update public.app_buy_offers set status = p_status where id = o.id;
end $$;
grant execute on function public.app_decide_buy_offer(uuid, text) to authenticated;

-- ---------- Trocas registradas e avaliações ----------
create table if not exists public.app_trade_deals (
  id uuid primary key default gen_random_uuid(),
  proposer uuid not null default auth.uid() references auth.users on delete cascade,
  partner uuid not null references auth.users on delete cascade,
  description text not null,
  status text not null default 'pendente' check (status in ('pendente', 'confirmada', 'recusada')),
  created_at timestamptz not null default now(),
  check (proposer <> partner)
);
alter table public.app_trade_deals enable row level security;
drop policy if exists "negocio: envolvidos veem" on public.app_trade_deals;
create policy "negocio: envolvidos veem" on public.app_trade_deals for select using (auth.uid() in (proposer, partner));
drop policy if exists "negocio: registrar" on public.app_trade_deals;
create policy "negocio: registrar" on public.app_trade_deals for insert with check (proposer = auth.uid() and status = 'pendente');

create table if not exists public.app_trade_ratings (
  id uuid primary key default gen_random_uuid(),
  deal_id uuid not null references public.app_trade_deals on delete cascade,
  rater uuid not null references auth.users on delete cascade,
  rated uuid not null references auth.users on delete cascade,
  stars integer not null check (stars between 1 and 5),
  comment text,
  created_at timestamptz not null default now(),
  unique (deal_id, rater)
);
alter table public.app_trade_ratings enable row level security;
drop policy if exists "avaliacao: todos veem" on public.app_trade_ratings;
create policy "avaliacao: todos veem" on public.app_trade_ratings for select using (true);

create or replace function public.app_on_deal() returns trigger
language plpgsql security definer set search_path = public as $$
declare who text;
begin
  select trainer_name into who from public.app_profiles where id = auth.uid();
  perform public.app_notify(new.partner, 'Confirme uma troca', who || ' registrou uma troca com você: ' || new.description, '/trocas-avaliacoes');
  return new;
end $$;
drop trigger if exists app_deal_notify on public.app_trade_deals;
create trigger app_deal_notify after insert on public.app_trade_deals
  for each row execute function public.app_on_deal();

create or replace function public.app_answer_deal(p_id uuid, p_accept boolean)
returns void language plpgsql security definer set search_path = public as $$
declare d public.app_trade_deals; who text;
begin
  select * into d from public.app_trade_deals where id = p_id and partner = auth.uid() and status = 'pendente' for update;
  if not found then raise exception 'Troca não encontrada.'; end if;
  update public.app_trade_deals set status = case when p_accept then 'confirmada' else 'recusada' end where id = d.id;
  select trainer_name into who from public.app_profiles where id = auth.uid();
  perform public.app_notify(d.proposer, case when p_accept then 'Troca confirmada! Avalie' else 'Troca recusada' end,
    case when p_accept then who || ' confirmou a troca. Conte como foi!' else who || ' não confirmou a troca.' end, '/trocas-avaliacoes');
end $$;
grant execute on function public.app_answer_deal(uuid, boolean) to authenticated;

create or replace function public.app_rate_deal(p_deal uuid, p_stars integer, p_comment text)
returns void language plpgsql security definer set search_path = public as $$
declare d public.app_trade_deals; other uuid; who text; existed boolean;
begin
  select * into d from public.app_trade_deals where id = p_deal and status = 'confirmada' and auth.uid() in (proposer, partner);
  if not found then raise exception 'Só dá para avaliar trocas confirmadas pelos dois.'; end if;
  other := case when d.proposer = auth.uid() then d.partner else d.proposer end;
  existed := exists (select 1 from public.app_trade_ratings where deal_id = d.id and rater = auth.uid());
  insert into public.app_trade_ratings (deal_id, rater, rated, stars, comment)
    values (d.id, auth.uid(), other, greatest(1, least(5, p_stars)), nullif(trim(p_comment), ''))
    on conflict (deal_id, rater) do update set stars = excluded.stars, comment = excluded.comment;
  if not existed then
    select trainer_name into who from public.app_profiles where id = auth.uid();
    perform public.app_notify(other, 'Você recebeu uma avaliação', who || ' te deu ' || repeat('★', greatest(1, least(5, p_stars))), '/treinador/' || other);
  end if;
end $$;
grant execute on function public.app_rate_deal(uuid, integer, text) to authenticated;

create or replace function public.app_reputation(p_user uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'average', coalesce((select avg(stars) from public.app_trade_ratings where rated = p_user), 0),
    'count', (select count(*) from public.app_trade_ratings where rated = p_user),
    'trades', (select count(*) from public.app_trade_deals where status = 'confirmada' and p_user in (proposer, partner)));
$$;
grant execute on function public.app_reputation(uuid) to anon, authenticated;

-- ---------- Estoque: movimentações e contagens ----------
create table if not exists public.app_stock_moves (
  id uuid primary key default gen_random_uuid(),
  product_id text not null,
  product_name text not null,
  delta integer not null,
  reason text not null,
  by_name text,
  created_at timestamptz not null default now()
);
create index if not exists app_stock_moves_product_idx on public.app_stock_moves (product_id, created_at desc);
alter table public.app_stock_moves enable row level security;
drop policy if exists "movimentos: loja ve" on public.app_stock_moves;
create policy "movimentos: loja ve" on public.app_stock_moves for select using (public.app_is_admin());

create or replace function public.app_on_stock_change() returns trigger
language plpgsql security definer set search_path = public as $$
declare who text; d integer;
begin
  d := new.stock - case when tg_op = 'INSERT' then 0 else old.stock end;
  if d <> 0 then
    select trainer_name into who from public.app_profiles where id = auth.uid();
    insert into public.app_stock_moves (product_id, product_name, delta, reason, by_name)
      values (new.id::text, new.name, d,
              coalesce(nullif(current_setting('app.stock_reason', true), ''), case when tg_op = 'INSERT' then 'Cadastro do produto' else 'Ajuste no cadastro' end),
              who);
  end if;
  return new;
end $$;
drop trigger if exists app_stock_change on public.app_products;
create trigger app_stock_change after insert or update of stock on public.app_products
  for each row execute function public.app_on_stock_change();

create or replace function public.app_adjust_stock(p_product text, p_delta integer, p_reason text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.app_is_admin() then raise exception 'Apenas a loja pode fazer isso.'; end if;
  perform set_config('app.stock_reason', coalesce(nullif(trim(p_reason), ''), 'Ajuste manual'), true);
  update public.app_products set stock = stock + p_delta where id::text = p_product;
  if not found then raise exception 'Produto não encontrado (cartas do estoque do site são ajustadas pelo painel do site).'; end if;
end $$;
grant execute on function public.app_adjust_stock(text, integer, text) to authenticated;

create table if not exists public.app_stock_counts (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  status text not null default 'aberta' check (status in ('aberta', 'finalizada', 'aplicada')),
  created_by_name text not null default '',
  items jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  finished_at timestamptz
);
alter table public.app_stock_counts enable row level security;
drop policy if exists "contagens: loja" on public.app_stock_counts;
create policy "contagens: loja" on public.app_stock_counts for all using (public.app_is_admin()) with check (public.app_is_admin());

create or replace function public.app_apply_count(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare c public.app_stock_counts; it jsonb;
begin
  if not public.app_is_admin() then raise exception 'Apenas a loja pode fazer isso.'; end if;
  select * into c from public.app_stock_counts where id = p_id for update;
  if not found then raise exception 'Contagem não encontrada.'; end if;
  if c.status <> 'finalizada' then raise exception 'Finalize a contagem antes de aplicar.'; end if;
  perform set_config('app.stock_reason', 'Contagem "' || c.name || '"', true);
  for it in select * from jsonb_array_elements(c.items) loop
    update public.app_products set stock = greatest((it->>'counted')::int, 0)
      where id::text = it->>'productId' and stock <> greatest((it->>'counted')::int, 0);
  end loop;
  update public.app_stock_counts set status = 'aplicada' where id = c.id;
end $$;
grant execute on function public.app_apply_count(uuid) to authenticated;

-- ---------- Equipe: só a conta da loja cria/promove administradores ----------
create or replace function public.app_set_role_by_email(p_email text, p_role text)
returns void language plpgsql security definer set search_path = public as $$
declare target public.app_profiles;
begin
  if not public.app_is_owner() then raise exception 'Apenas a conta principal da loja pode fazer isso.'; end if;
  if p_role not in ('player', 'admin') then raise exception 'Papel inválido.'; end if;
  select * into target from public.app_profiles where lower(email) = lower(trim(p_email));
  if not found then raise exception 'Nenhuma conta com este e-mail. A pessoa precisa criar a conta no app antes.'; end if;
  if target.id = auth.uid() then raise exception 'Você não pode mudar o seu próprio papel.'; end if;
  update public.app_profiles set role = p_role where id = target.id;
  if p_role = 'admin' then
    perform public.app_notify(target.id, 'Você agora é administrador da loja', 'O Painel da loja apareceu na aba Perfil.', '/admin');
  end if;
end $$;
grant execute on function public.app_set_role_by_email(text, text) to authenticated;

-- ---------- Excluir conta (exigência da Google Play / LGPD) ----------
create or replace function public.app_delete_account()
returns void language plpgsql security definer set search_path = public, auth as $$
declare me uuid := auth.uid(); r public.app_reservations;
begin
  if me is null then raise exception 'Entre na sua conta para continuar.'; end if;
  if exists (select 1 from public.app_profiles where id = me and role = 'owner') then
    raise exception 'A conta principal da loja não pode ser excluída pelo app.'; end if;
  for r in select * from public.app_reservations where user_id = me and status = 'ativa' loop
    perform set_config('app.stock_reason', 'Reserva cancelada (conta excluída)', true);
    perform public.app_return_stock(r.product_id, r.qty);
  end loop;
  -- pedidos ficam para a contabilidade da loja, sem os dados pessoais
  update public.app_orders set customer_name = 'Conta excluída', customer_email = '', customer_phone = '', cpf = null, address = null
    where user_id = me;
  begin
    delete from auth.users where id = me; -- apaga perfil, listas, fichários, amizades etc. (on delete cascade)
  exception when foreign_key_violation then
    raise exception 'Sua conta tem pedidos ou dados no site que impedem a exclusão automática. Fale com a loja para excluir.';
  end;
end $$;
grant execute on function public.app_delete_account() to authenticated;

-- =====================================================================
-- Depois de criar sua conta no app, torne-a a conta principal da loja:
--   update public.app_profiles set role = 'owner' where email = 'SEU-EMAIL@exemplo.com';
-- Os administradores (funcionários) são criados depois pelo próprio app:
--   Painel da loja → Equipe.
-- =====================================================================
