-- =====================================================================
-- Etapa 2: integração app + site (pedidos, Pokémon e fidelidade)
-- Rode uma vez (migração no Lovable). Pode rodar de novo sem estragar nada.
-- Nada aqui apaga dados. Os valores iniciais da fidelidade são os de hoje.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1) Pokémon preferido para todas as contas
-- ---------------------------------------------------------------------
-- A coluna app_profiles.staff_pokemon passa a valer para qualquer conta.
-- Tema colorido, emblemas e conquistas em ouro continuam só para a equipe
-- (isso é decidido no app pelo role).
create or replace view public.app_public_trainers as
  select id, trainer_name, address->>'city' as city, address->>'state' as state,
         case when show_whatsapp then phone end as whatsapp,
         avatar, friend_code, bio, visibility, featured_badges, favorite_wants, created_at,
         role,
         staff_pokemon
  from public.app_profiles;
revoke select on public.app_public_trainers from anon, public;
grant select on public.app_public_trainers to authenticated;

-- Quem escolhe o Pokémon no app também o vê como 1º favorito no site
-- (profiles.favorite_pokemons, até 3 nomes, sem repetir).
create or replace function public.app_sync_favorite_pokemon() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_name text;
begin
  v_name := nullif(trim(new.staff_pokemon->>'name'), '');
  if v_name is null then return new; end if;
  if tg_op = 'UPDATE' and old.staff_pokemon is not null and old.staff_pokemon->>'name' = new.staff_pokemon->>'name' then
    return new;
  end if;
  v_name := upper(left(v_name, 1)) || substr(v_name, 2);
  update public.profiles p
     set favorite_pokemons = (array[v_name] || array(
           select x from unnest(coalesce(p.favorite_pokemons, '{}'::text[])) as x
            where lower(x) <> lower(v_name)))[1:3]
   where p.user_id = new.id;
  return new;
exception when others then
  return new;
end;
$$;
drop trigger if exists app_sync_favorite_pokemon on public.app_profiles;
create trigger app_sync_favorite_pokemon
  after insert or update of staff_pokemon on public.app_profiles
  for each row execute function public.app_sync_favorite_pokemon();

-- ---------------------------------------------------------------------
-- 2) Regras de fidelidade configuráveis (lidas pelo site e pelo app)
-- ---------------------------------------------------------------------
create table if not exists public.loyalty_settings (
  id boolean primary key default true check (id),
  reais_per_point integer not null default 5 check (reais_per_point between 1 and 1000),
  points_per_redeem_block integer not null default 100 check (points_per_redeem_block between 1 and 100000),
  cents_per_redeem_block integer not null default 500 check (cents_per_redeem_block between 1 and 10000000),
  min_redeem_points integer not null default 100 check (min_redeem_points >= 1),
  signup_bonus_points integer not null default 50 check (signup_bonus_points >= 0),
  birthday_bonus_points integer not null default 100 check (birthday_bonus_points >= 0),
  expiration_months integer not null default 12 check (expiration_months between 1 and 120),
  silver_threshold integer not null default 500 check (silver_threshold >= 1),
  gold_threshold integer not null default 2000 check (gold_threshold >= 2),
  silver_multiplier_bp integer not null default 12500 check (silver_multiplier_bp between 10000 and 100000),
  gold_multiplier_bp integer not null default 15000 check (gold_multiplier_bp between 10000 and 100000),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users on delete set null,
  check (gold_threshold > silver_threshold)
);
insert into public.loyalty_settings (id) values (true) on conflict (id) do nothing;
alter table public.loyalty_settings enable row level security;
drop policy if exists "fidelidade: regras publicas" on public.loyalty_settings;
create policy "fidelidade: regras publicas" on public.loyalty_settings for select using (true);
revoke insert, update, delete on public.loyalty_settings from anon, authenticated, public;
grant select on public.loyalty_settings to anon, authenticated;
grant all on public.loyalty_settings to service_role;

-- histórico de mudanças nas regras
create table if not exists public.loyalty_settings_log (
  id uuid primary key default gen_random_uuid(),
  changed_by uuid references auth.users on delete set null,
  before jsonb not null,
  after jsonb not null,
  reason text,
  created_at timestamptz not null default now()
);
alter table public.loyalty_settings_log enable row level security;
revoke all on public.loyalty_settings_log from anon, authenticated, public;
grant all on public.loyalty_settings_log to service_role;

-- quem pode mexer na fidelidade: admin do site ou admin/dono do app
create or replace function public.app_is_loyalty_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select public.app_is_admin() or public.has_role(auth.uid(), 'admin'::app_role);
$$;

-- As funções do site passam a ler as regras da tabela (mesmo resultado com os valores iniciais).
create or replace function public.user_tier(_user_id uuid)
returns text language sql stable security definer set search_path = public as $$
  select case
    when public.user_lifetime_earned(_user_id) >= s.gold_threshold then 'gold'
    when public.user_lifetime_earned(_user_id) >= s.silver_threshold then 'silver'
    else 'bronze'
  end
  from public.loyalty_settings s where s.id;
$$;

create or replace function public.user_tier_multiplier_bp(_user_id uuid)
returns integer language sql stable security definer set search_path = public as $$
  select case public.user_tier(_user_id)
    when 'gold' then s.gold_multiplier_bp
    when 'silver' then s.silver_multiplier_bp
    else 10000
  end
  from public.loyalty_settings s where s.id;
$$;

create or replace function public.award_signup_points()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_points integer;
begin
  select signup_bonus_points into v_points from public.loyalty_settings where id;
  if coalesce(v_points, 50) > 0 then
    insert into public.loyalty_points_ledger(user_id, delta, reason, description)
    values (new.user_id, coalesce(v_points, 50), 'signup', 'Bônus de boas-vindas');
  end if;
  return new;
exception when others then
  return new;
end;
$$;

create or replace function public.award_birthday_points_today()
returns integer language plpgsql security definer set search_path = public as $$
declare inserted_count integer := 0; cur_year integer; v_points integer;
begin
  select birthday_bonus_points into v_points from public.loyalty_settings where id;
  v_points := coalesce(v_points, 100);
  if v_points <= 0 then return 0; end if;
  cur_year := extract(year from current_date)::int;
  with ins as (
    insert into public.loyalty_points_ledger(user_id, delta, reason, year_bucket, description)
    select p.user_id, v_points, 'birthday', cur_year, 'Feliz aniversário! 🎂'
    from public.profiles p
    where p.birth_date is not null
      and extract(month from p.birth_date) = extract(month from current_date)
      and extract(day from p.birth_date) = extract(day from current_date)
    on conflict do nothing
    returning 1
  )
  select count(*) into inserted_count from ins;
  return inserted_count;
end;
$$;

create or replace function public.expire_old_loyalty_points()
returns integer language plpgsql security definer set search_path = public as $$
declare
  rec record;
  to_expire integer;
  inserted_count integer := 0;
  v_months integer;
begin
  select expiration_months into v_months from public.loyalty_settings where id;
  v_months := coalesce(v_months, 12);
  for rec in
    with old_credits as (
      select user_id, coalesce(sum(delta), 0)::int as old_pos
      from public.loyalty_points_ledger
      where delta > 0
        and reason in ('signup','birthday','order_earned','admin_adjust','refund')
        and created_at < now() - make_interval(months => v_months)
      group by user_id
    ),
    debits as (
      select user_id, coalesce(sum(-delta), 0)::int as total_debit
      from public.loyalty_points_ledger where delta < 0 group by user_id
    ),
    balances as (
      select user_id, coalesce(sum(delta), 0)::int as bal
      from public.loyalty_points_ledger group by user_id
    )
    select o.user_id,
           least(greatest(o.old_pos - coalesce(d.total_debit, 0), 0), b.bal)::int as expire_amount
    from old_credits o
    join balances b on b.user_id = o.user_id
    left join debits d on d.user_id = o.user_id
    where b.bal > 0
  loop
    to_expire := rec.expire_amount;
    if to_expire > 0 then
      insert into public.loyalty_points_ledger(user_id, delta, reason, description)
      values (rec.user_id, -to_expire, 'expiration', format('Pontos expirados (%s meses)', v_months));
      inserted_count := inserted_count + 1;
    end if;
  end loop;
  return inserted_count;
end;
$$;
revoke execute on function public.expire_old_loyalty_points() from anon, public, authenticated;
grant execute on function public.expire_old_loyalty_points() to service_role;

-- Alterar regras (hub de fidelidade do app ou painel do site). Motivo obrigatório.
create or replace function public.app_update_loyalty_settings(p_rules jsonb, p_reason text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_before jsonb; v_after jsonb;
begin
  if not public.app_is_loyalty_admin() then raise exception 'Acesso negado.'; end if;
  if length(trim(coalesce(p_reason, ''))) < 5 then raise exception 'Explique o motivo da mudança (mínimo 5 letras).'; end if;
  select to_jsonb(s) into v_before from public.loyalty_settings s where id for update;
  update public.loyalty_settings set
    reais_per_point = coalesce((p_rules->>'reais_per_point')::int, reais_per_point),
    points_per_redeem_block = coalesce((p_rules->>'points_per_redeem_block')::int, points_per_redeem_block),
    cents_per_redeem_block = coalesce((p_rules->>'cents_per_redeem_block')::int, cents_per_redeem_block),
    min_redeem_points = coalesce((p_rules->>'min_redeem_points')::int, min_redeem_points),
    signup_bonus_points = coalesce((p_rules->>'signup_bonus_points')::int, signup_bonus_points),
    birthday_bonus_points = coalesce((p_rules->>'birthday_bonus_points')::int, birthday_bonus_points),
    expiration_months = coalesce((p_rules->>'expiration_months')::int, expiration_months),
    silver_threshold = coalesce((p_rules->>'silver_threshold')::int, silver_threshold),
    gold_threshold = coalesce((p_rules->>'gold_threshold')::int, gold_threshold),
    silver_multiplier_bp = coalesce((p_rules->>'silver_multiplier_bp')::int, silver_multiplier_bp),
    gold_multiplier_bp = coalesce((p_rules->>'gold_multiplier_bp')::int, gold_multiplier_bp),
    updated_at = now(),
    updated_by = auth.uid()
  where id;
  select to_jsonb(s) into v_after from public.loyalty_settings s where id;
  insert into public.loyalty_settings_log(changed_by, before, after, reason)
  values (auth.uid(), v_before, v_after, trim(p_reason));
  return v_after;
end;
$$;
revoke execute on function public.app_update_loyalty_settings(jsonb, text) from anon, public;
grant execute on function public.app_update_loyalty_settings(jsonb, text) to authenticated;

-- ---------------------------------------------------------------------
-- 3) Pedidos do site para os admins do app (somente leitura)
--    Mudanças de status passam pela API do site (/api/public/app/admin/*),
--    que manda os mesmos e-mails do painel do site.
-- ---------------------------------------------------------------------

-- modalidade de envio do pedido, no vocabulário do app
create or replace function public.app_order_modality(o public.orders) returns text
language sql stable set search_path = public as $$
  select case
    when o.shipping_method = 'fixed' then 'correios'
    when o.shipping_method = 'card_stack' then 'pilha'
    when o.shipping_method = 'arrange' then coalesce(o.schedule_kind, 'pickup')
    else o.shipping_method
  end;
$$;

create or replace function public.app_order_json(o public.orders) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id', o.id,
    'code', upper(left(o.id::text, 8)),
    'createdAt', o.created_at,
    'status', o.status,
    'origin', o.origin,
    'modality', public.app_order_modality(o),
    'paymentMethod', o.payment_method,
    'shippingMethod', o.shipping_method,
    'shippingService', o.superfrete_service_name,
    'scheduleKind', o.schedule_kind,
    'scheduledAt', o.scheduled_at,
    'event', (select jsonb_build_object('id', e.id, 'name', e.name) from public.events e where e.id = o.event_id),
    'handDeliveryFeeStatus', o.hand_delivery_fee_status,
    'trackingCode', o.tracking_code,
    'trackingUrl', o.tracking_url,
    'carrier', o.carrier,
    'fulfillmentGroupId', o.fulfillment_group_id,
    'subtotalCents', o.subtotal_cents,
    'discountCents', o.discount_cents,
    'couponCode', o.coupon_code,
    'pointsRedeemed', o.points_redeemed,
    'pointsEarned', o.points_earned,
    'storeCreditCents', o.store_credit_cents,
    'shippingCents', o.shipping_cost_cents,
    'totalCents', o.total_cents,
    'notes', o.notes,
    'recipient', jsonb_build_object(
      'name', o.recipient_name, 'phone', o.phone, 'email', o.email,
      'cep', o.cep, 'street', o.street, 'number', o.number, 'complement', o.complement,
      'neighborhood', o.neighborhood, 'city', o.city, 'state', o.state),
    'customer', jsonb_build_object(
      'userId', o.user_id,
      'trainerName', (select nullif(ap.trainer_name, '') from public.app_profiles ap where ap.id = o.user_id),
      'pokemon', (select ap.staff_pokemon from public.app_profiles ap where ap.id = o.user_id),
      'favoritePokemons', (select to_jsonb(p.favorite_pokemons) from public.profiles p where p.user_id = o.user_id)),
    'items', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', i.id, 'cardId', i.card_id, 'name', i.card_name, 'image', i.card_image,
        'collection', i.collection, 'number', i.card_number, 'finish', i.finish,
        'language', i.language, 'condition', i.condition, 'quantity', i.quantity,
        'cancelledQuantity', i.cancelled_quantity, 'unitPriceCents', i.unit_price_cents,
        'pickedAt', i.picked_at) order by i.created_at)
      from public.order_items i where i.order_id = o.id), '[]'::jsonb),
    'survey', (select jsonb_build_object('satisfaction', s.satisfaction, 'comment', s.comment,
                       'howFoundUs', s.how_found_us, 'skipped', s.skipped, 'createdAt', s.created_at)
               from public.post_purchase_surveys s where s.order_id = o.id limit 1)
  );
$$;
revoke execute on function public.app_order_json(public.orders) from anon, public, authenticated;

-- lista para o painel da loja: filtros por status, modalidade (correios, pickup,
-- delivery, event, pilha, to_define, arte_em_cards), origem e busca
create or replace function public.app_admin_orders(
  p_statuses text[] default null,
  p_modality text default null,
  p_origin text default null,
  p_search text default null,
  p_limit integer default 50,
  p_offset integer default 0
) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_result jsonb;
begin
  if not public.app_is_admin() then raise exception 'Acesso negado.'; end if;
  select coalesce(jsonb_agg(public.app_order_json(x.o) order by (x.o).created_at desc), '[]'::jsonb)
    into v_result
    from (
      select o from public.orders o
       where (p_statuses is null or o.status = any(p_statuses))
         and (p_modality is null or public.app_order_modality(o) = p_modality)
         and (p_origin is null or o.origin = p_origin)
         and (p_search is null or trim(p_search) = ''
              or o.recipient_name ilike '%' || trim(p_search) || '%'
              or o.email ilike '%' || trim(p_search) || '%'
              or o.id::text ilike trim(p_search) || '%')
       order by o.created_at desc
       limit least(greatest(coalesce(p_limit, 50), 1), 200)
       offset greatest(coalesce(p_offset, 0), 0)
    ) x;
  return v_result;
end;
$$;
revoke execute on function public.app_admin_orders(text[], text, text, text, integer, integer) from anon, public;
grant execute on function public.app_admin_orders(text[], text, text, text, integer, integer) to authenticated;

create or replace function public.app_admin_order(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v jsonb;
begin
  if not public.app_is_admin() then raise exception 'Acesso negado.'; end if;
  select public.app_order_json(o) into v from public.orders o where o.id = p_id;
  if v is null then raise exception 'Pedido não encontrado.'; end if;
  return v;
end;
$$;
revoke execute on function public.app_admin_order(uuid) from anon, public;
grant execute on function public.app_admin_order(uuid) to authenticated;

-- contagem por modalidade e status (abas do painel), só pedidos em andamento
create or replace function public.app_admin_order_counts() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v jsonb;
begin
  if not public.app_is_admin() then raise exception 'Acesso negado.'; end if;
  select coalesce(jsonb_object_agg(modality, total), '{}'::jsonb) into v
    from (
      select public.app_order_modality(o) as modality, count(*) as total
        from public.orders o
       where o.status not in ('delivered', 'cancelled')
       group by 1
    ) t;
  return jsonb_build_object(
    'byModality', v,
    'cancellationRequested', (select count(*) from public.orders where status = 'cancellation_requested'),
    'pending', (select count(*) from public.orders where status = 'pending')
  );
end;
$$;
revoke execute on function public.app_admin_order_counts() from anon, public;
grant execute on function public.app_admin_order_counts() to authenticated;

-- ---------------------------------------------------------------------
-- 4) Avaliações dos pedidos (aba da loja)
-- ---------------------------------------------------------------------
create or replace function public.app_admin_surveys(p_limit integer default 50, p_offset integer default 0)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.app_is_admin() then raise exception 'Acesso negado.'; end if;
  return jsonb_build_object(
    'summary', (
      select jsonb_build_object(
        'answered', count(*) filter (where not s.skipped),
        'average', round(avg(s.satisfaction) filter (where not s.skipped and s.satisfaction is not null), 2),
        'byScore', coalesce((select jsonb_object_agg(satisfaction, n) from (
            select satisfaction, count(*) n from public.post_purchase_surveys
             where not skipped and satisfaction is not null group by satisfaction) x), '{}'::jsonb),
        'howFoundUs', coalesce((select jsonb_object_agg(how_found_us, n) from (
            select how_found_us, count(*) n from public.post_purchase_surveys
             where not skipped and how_found_us is not null group by how_found_us) y), '{}'::jsonb))
      from public.post_purchase_surveys s),
    'items', coalesce((
      select jsonb_agg(z.r order by (z.r->>'createdAt') desc) from (
        select jsonb_build_object(
          'id', s.id, 'orderId', s.order_id, 'orderCode', upper(left(s.order_id::text, 8)),
          'satisfaction', s.satisfaction, 'comment', s.comment, 'howFoundUs', s.how_found_us,
          'createdAt', s.created_at, 'customerName', o.recipient_name, 'origin', o.origin,
          'pokemon', (select ap.staff_pokemon from public.app_profiles ap where ap.id = s.user_id)) as r
          from public.post_purchase_surveys s
          left join public.orders o on o.id = s.order_id
         where not s.skipped
         order by s.created_at desc
         limit least(greatest(coalesce(p_limit, 50), 1), 200)
        offset greatest(coalesce(p_offset, 0), 0)
      ) z), '[]'::jsonb)
  );
end;
$$;
revoke execute on function public.app_admin_surveys(integer, integer) from anon, public;
grant execute on function public.app_admin_surveys(integer, integer) to authenticated;

-- ---------------------------------------------------------------------
-- 5) Hub de fidelidade (admins do app)
-- ---------------------------------------------------------------------
create or replace function public.app_admin_loyalty_summary() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.app_is_admin() then raise exception 'Acesso negado.'; end if;
  return jsonb_build_object(
    'rules', (select to_jsonb(s) - 'id' from public.loyalty_settings s where s.id),
    'outstandingPoints', (select coalesce(sum(delta), 0) from public.loyalty_points_ledger),
    'earnedLast30', (select coalesce(sum(delta), 0) from public.loyalty_points_ledger
                      where delta > 0 and created_at > now() - interval '30 days'),
    'redeemedLast30', (select coalesce(-sum(delta), 0) from public.loyalty_points_ledger
                        where reason = 'order_redeemed' and created_at > now() - interval '30 days'),
    'expiredLast30', (select coalesce(-sum(delta), 0) from public.loyalty_points_ledger
                       where reason = 'expiration' and created_at > now() - interval '30 days'),
    'membersWithPoints', (select count(*) from (select user_id from public.loyalty_points_ledger
                           group by user_id having sum(delta) > 0) m),
    'recentChanges', coalesce((select jsonb_agg(jsonb_build_object('at', l.created_at, 'reason', l.reason,
                        'before', l.before - 'updated_at' - 'updated_by' - 'id',
                        'after', l.after - 'updated_at' - 'updated_by' - 'id') order by l.created_at desc)
                       from (select * from public.loyalty_settings_log order by created_at desc limit 10) l), '[]'::jsonb)
  );
end;
$$;
revoke execute on function public.app_admin_loyalty_summary() from anon, public;
grant execute on function public.app_admin_loyalty_summary() to authenticated;

-- clientes com saldo (busca por nome ou e-mail)
create or replace function public.app_admin_loyalty_customers(p_search text default null, p_limit integer default 50)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.app_is_admin() then raise exception 'Acesso negado.'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'userId', t.user_id, 'name', t.name, 'email', t.email, 'balance', t.balance,
      'tier', public.user_tier(t.user_id), 'lifetimeEarned', public.user_lifetime_earned(t.user_id),
      'pokemon', (select ap.staff_pokemon from public.app_profiles ap where ap.id = t.user_id))
      order by t.balance desc)
    from (
      select u.id as user_id,
             coalesce(nullif(p.full_name, ''), nullif(ap.name, ''), u.email) as name,
             u.email,
             coalesce((select sum(delta) from public.loyalty_points_ledger l where l.user_id = u.id), 0)::int as balance
        from auth.users u
        left join public.profiles p on p.user_id = u.id
        left join public.app_profiles ap on ap.id = u.id
       where (p_search is null or trim(p_search) = ''
              or u.email ilike '%' || trim(p_search) || '%'
              or p.full_name ilike '%' || trim(p_search) || '%'
              or ap.name ilike '%' || trim(p_search) || '%'
              or ap.trainer_name ilike '%' || trim(p_search) || '%')
       order by 4 desc
       limit least(greatest(coalesce(p_limit, 50), 1), 200)
    ) t
  ), '[]'::jsonb);
end;
$$;
revoke execute on function public.app_admin_loyalty_customers(text, integer) from anon, public;
grant execute on function public.app_admin_loyalty_customers(text, integer) to authenticated;

create or replace function public.app_admin_loyalty_history(p_user uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.app_is_admin() then raise exception 'Acesso negado.'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', l.id, 'delta', l.delta, 'reason', l.reason,
             'description', l.description, 'orderId', l.order_id, 'createdAt', l.created_at)
             order by l.created_at desc)
      from (select * from public.loyalty_points_ledger where user_id = p_user
             order by created_at desc limit 100) l
  ), '[]'::jsonb);
end;
$$;
revoke execute on function public.app_admin_loyalty_history(uuid) from anon, public;
grant execute on function public.app_admin_loyalty_history(uuid) to authenticated;

-- ajuste manual com justificativa (fica no extrato do cliente)
create or replace function public.app_admin_loyalty_adjust(p_user uuid, p_delta integer, p_reason text)
returns integer language plpgsql security definer set search_path = public as $$
declare v_balance integer;
begin
  if not public.app_is_admin() then raise exception 'Acesso negado.'; end if;
  if p_delta is null or p_delta = 0 or abs(p_delta) > 100000 then raise exception 'Quantidade de pontos inválida.'; end if;
  if length(trim(coalesce(p_reason, ''))) < 5 then raise exception 'Explique o motivo do ajuste (mínimo 5 letras).'; end if;
  perform pg_advisory_xact_lock(hashtext('loyalty:' || p_user::text));
  select coalesce(sum(delta), 0) into v_balance from public.loyalty_points_ledger where user_id = p_user;
  if v_balance + p_delta < 0 then raise exception 'O cliente não tem pontos suficientes para esse ajuste.'; end if;
  insert into public.loyalty_points_ledger(user_id, delta, reason, description, metadata)
  values (p_user, p_delta, 'admin_adjust', trim(p_reason),
          jsonb_build_object('by', auth.uid(), 'via', 'app'));
  return v_balance + p_delta;
end;
$$;
revoke execute on function public.app_admin_loyalty_adjust(uuid, integer, text) from anon, public;
grant execute on function public.app_admin_loyalty_adjust(uuid, integer, text) to authenticated;