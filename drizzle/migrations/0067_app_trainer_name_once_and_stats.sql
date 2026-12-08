-- =====================================================================
-- Migração v1.9: nome de treinador (troca 1 vez) e conquistas novas
-- Rode uma vez no Lovable (migração). Pode rodar de novo sem estragar nada.
-- Não muda nenhuma tabela do site: só LÊ public.orders para contar as compras.
-- =====================================================================

-- ---------- Nome de treinador: cada pessoa troca 1 vez; depois só a loja ----------
alter table public.app_profiles add column if not exists trainer_name_changed_at timestamptz;

create or replace function public.app_guard_trainer_name() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.trainer_name is distinct from old.trainer_name then
    new.trainer_name := trim(new.trainer_name);
    if length(new.trainer_name) < 3 or length(new.trainer_name) > 20 then
      raise exception 'O nome de treinador precisa ter de 3 a 20 letras.'; end if;
    if coalesce(current_setting('app.admin_rename', true), '') = 'on' then return new; end if;
    if old.trainer_name_changed_at is not null then
      raise exception 'Você já trocou seu nome de treinador uma vez. Para trocar de novo, fale com a loja.'; end if;
    new.trainer_name_changed_at := now();
  end if;
  return new;
end $$;
drop trigger if exists app_guard_trainer_name on public.app_profiles;
create trigger app_guard_trainer_name before update of trainer_name on public.app_profiles
  for each row execute function public.app_guard_trainer_name();

-- Loja: troca o nome de treinador de alguém (não gasta a troca da pessoa)
create or replace function public.app_admin_rename_trainer(p_user uuid, p_name text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.app_is_admin() then raise exception 'Apenas a loja pode fazer isso.'; end if;
  perform set_config('app.admin_rename', 'on', true);
  update public.app_profiles set trainer_name = p_name where id = p_user;
  if not found then raise exception 'Treinador não encontrado.'; end if;
  perform set_config('app.admin_rename', '', true);
  perform public.app_notify(p_user, 'Nome de treinador alterado', 'A loja trocou seu nome de treinador para ' || trim(p_name) || '.', '/perfil-editar');
end $$;
revoke execute on function public.app_admin_rename_trainer(uuid, text) from anon, public;
grant execute on function public.app_admin_rename_trainer(uuid, text) to authenticated;

-- ---------- Contagens das conquistas ----------
-- purchases: pedidos antigos do app + pedidos pagos no site (checkout novo e leilão)
-- trades: trocas confirmadas • auctions: arremates finalizados • sales: vendas aceitas pela loja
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
    'purchases', (select count(*) from public.app_orders where user_id = p_user and status not in ('cancelado', 'aguardando_pagamento'))
               + (select count(*) from public.orders where user_id = p_user
                    and status::text in ('paid', 'preparing', 'separated', 'shipped', 'awaiting_pickup', 'cards_pending_delivery', 'delivered')),
    'tournaments', (select count(*) from public.app_registrations r join public.app_tournaments t on t.id = r.tournament_id
                    where r.user_id = p_user and t.status = 'finalizado'),
    'wins', (select count(*) from places where place = 1),
    'podiums', (select count(*) from places where place <= 3),
    'binderCards', (select coalesce(sum(jsonb_array_length(items)), 0) from public.app_binders where user_id = p_user),
    'tradeItems', (select count(*) from public.app_trade_items where user_id = p_user),
    'trades', (select count(*) from public.app_trade_deals where status = 'confirmada' and p_user in (proposer, partner)),
    'friends', (select count(*) from public.app_friendships where status = 'accepted' and p_user in (requester, addressee)),
    'auctions', (select count(*) from public.app_auction_lots where leader_id = p_user and status = 'vendido' and order_id is not null),
    'sales', (select count(*) from public.app_buy_offers where user_id = p_user and status in ('aceita', 'concluida'))
  );
$$;
revoke execute on function public.app_trainer_stats(uuid) from anon, public;
grant execute on function public.app_trainer_stats(uuid) to authenticated;