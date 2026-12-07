-- =====================================================================
-- Migração v1.7: Leilão pelo app (ao vivo, um lote por vez, com lance máximo)
-- Rode uma vez no Lovable (migração). Pode rodar de novo sem estragar nada.
-- Não muda nenhuma tabela do site. O arremate vira um pedido no site do mesmo jeito
-- que o robô do WhatsApp já faz (orders com origin 'auction', pago em /pay/<pedido>).
-- Precisa da migração v1.6 (punições) antes.
-- =====================================================================

create table if not exists public.app_auctions (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text,
  status text not null default 'rascunho' check (status in ('rascunho', 'agendado', 'ao_vivo', 'encerrado', 'cancelado')),
  starts_at timestamptz,
  lot_seconds integer not null default 120 check (lot_seconds between 20 and 3600),     -- duração de cada lote
  extend_seconds integer not null default 20 check (extend_seconds between 0 and 300),  -- lance no fim estende
  gap_seconds integer not null default 10 check (gap_seconds between 0 and 600),        -- pausa entre lotes
  payment_hours integer not null default 48 check (payment_hours between 1 and 720),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.app_auction_lots (
  id uuid primary key default gen_random_uuid(),
  auction_id uuid not null references public.app_auctions on delete cascade,
  seq integer not null default 1,
  name text not null,
  details text,                 -- coleção • número • idioma • acabamento
  condition text,
  notes text,
  photos text[] not null default '{}',   -- fotos reais da carta
  start_cents integer not null default 100 check (start_cents >= 0),
  increment_cents integer not null default 100 check (increment_cents > 0),
  status text not null default 'aguardando' check (status in ('aguardando', 'ao_vivo', 'vendido', 'sem_lance', 'cancelado')),
  opens_at timestamptz,
  ends_at timestamptz,
  current_cents integer,
  leader_id uuid references auth.users on delete set null,
  leader_name text,
  bids_count integer not null default 0,
  pay_until timestamptz,
  order_id uuid,                -- pedido criado no site (public.orders)
  finalized_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists app_auction_lots_auction on public.app_auction_lots (auction_id, seq);
create index if not exists app_auction_lots_leader on public.app_auction_lots (leader_id);

create table if not exists public.app_auction_bids (
  id uuid primary key default gen_random_uuid(),
  lot_id uuid not null references public.app_auction_lots on delete cascade,
  user_id uuid references auth.users on delete set null,
  user_name text not null,
  amount_cents integer not null,
  auto boolean not null default false,   -- lance coberto automaticamente pelo lance máximo
  created_at timestamptz not null default now()
);
create index if not exists app_auction_bids_lot on public.app_auction_bids (lot_id, created_at desc);

-- lance máximo de cada pessoa (secreto: só o dono vê o próprio)
create table if not exists public.app_auction_maxbids (
  lot_id uuid not null references public.app_auction_lots on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  max_cents integer not null,
  updated_at timestamptz not null default now(),
  primary key (lot_id, user_id)
);

alter table public.app_auctions enable row level security;
alter table public.app_auction_lots enable row level security;
alter table public.app_auction_bids enable row level security;
alter table public.app_auction_maxbids enable row level security;

drop policy if exists "leilao: todos veem publicados" on public.app_auctions;
create policy "leilao: todos veem publicados" on public.app_auctions for select
  using (status <> 'rascunho' or public.app_is_admin());
drop policy if exists "leilao: loja gerencia" on public.app_auctions;
create policy "leilao: loja gerencia" on public.app_auctions for all
  using (public.app_is_admin()) with check (public.app_is_admin());

drop policy if exists "lote: todos veem publicados" on public.app_auction_lots;
create policy "lote: todos veem publicados" on public.app_auction_lots for select
  using (public.app_is_admin() or exists (select 1 from public.app_auctions a where a.id = auction_id and a.status <> 'rascunho'));
drop policy if exists "lote: loja gerencia" on public.app_auction_lots;
create policy "lote: loja gerencia" on public.app_auction_lots for all
  using (public.app_is_admin()) with check (public.app_is_admin());

drop policy if exists "lance: todos veem" on public.app_auction_bids;
create policy "lance: todos veem" on public.app_auction_bids for select
  using (exists (select 1 from public.app_auction_lots l join public.app_auctions a on a.id = l.auction_id
                 where l.id = lot_id and a.status <> 'rascunho') or public.app_is_admin());

drop policy if exists "lance maximo: so o dono" on public.app_auction_maxbids;
create policy "lance maximo: so o dono" on public.app_auction_maxbids for select using (user_id = auth.uid());

grant select on public.app_auctions, public.app_auction_lots, public.app_auction_bids to anon, authenticated;
grant select on public.app_auction_maxbids to authenticated;
grant insert, update, delete on public.app_auctions, public.app_auction_lots to authenticated;

-- dinheiro no formato brasileiro: R$ 1.234,56
create or replace function public.app_brl(p_cents integer) returns text
language sql immutable as $$
  select 'R$ ' || translate(to_char(coalesce(p_cents, 0) / 100.0, 'FM999,999,990.00'), ',.', '.,');
$$;

-- Avança o leilão: abre o próximo lote, fecha o lote vencido.
-- Qualquer pessoa vendo o leilão chama (o app chama a cada poucos segundos). Pode chamar à vontade.
create or replace function public.app_auction_tick(p_auction uuid) returns void
language plpgsql security definer set search_path = public as $$
declare a public.app_auctions; l public.app_auction_lots; nxt public.app_auction_lots; i integer := 0;
begin
  select * into a from public.app_auctions where id = p_auction for update;
  if not found then return; end if;
  if a.status = 'agendado' and a.starts_at is not null and a.starts_at <= now() then
    update public.app_auctions set status = 'ao_vivo', updated_at = now() where id = a.id;
    a.status := 'ao_vivo';
  end if;
  if a.status <> 'ao_vivo' then return; end if;

  loop
    i := i + 1;
    exit when i > 3;
    select * into l from public.app_auction_lots where auction_id = a.id and status = 'ao_vivo' order by seq limit 1 for update;
    if found then
      exit when l.ends_at > now();
      -- fecha o lote
      if l.leader_id is not null then
        update public.app_auction_lots set status = 'vendido', pay_until = l.ends_at + make_interval(hours => a.payment_hours)
          where id = l.id;
        perform public.app_notify(l.leader_id, 'Você arrematou! 🎉',
          l.name || ' por ' || public.app_brl(l.current_cents) || '. Escolha a entrega e pague em até ' || a.payment_hours || 'h.',
          '/arremates');
        perform public.app_notify_staff('Lote arrematado', l.name || ' – ' || coalesce(l.leader_name, '') || ' – ' || public.app_brl(l.current_cents), '/admin/leiloes');
      else
        update public.app_auction_lots set status = 'sem_lance' where id = l.id;
      end if;
    end if;
    -- abre o próximo
    select * into nxt from public.app_auction_lots where auction_id = a.id and status = 'aguardando' order by seq limit 1 for update;
    if not found then
      if not exists (select 1 from public.app_auction_lots where auction_id = a.id and status = 'ao_vivo') then
        update public.app_auctions set status = 'encerrado', updated_at = now() where id = a.id;
      end if;
      exit;
    end if;
    update public.app_auction_lots set status = 'ao_vivo',
      opens_at = now() + make_interval(secs => case when l.id is null then 0 else a.gap_seconds end),
      ends_at = now() + make_interval(secs => (case when l.id is null then 0 else a.gap_seconds end) + a.lot_seconds)
      where id = nxt.id;
    exit;
  end loop;
end $$;
grant execute on function public.app_auction_tick(uuid) to anon, authenticated;

-- Dar lance. p_max_cents é o máximo que a pessoa aceita pagar; o app cobre os outros lances por ela.
create or replace function public.app_auction_bid(p_lot uuid, p_max_cents integer) returns jsonb
language plpgsql security definer set search_path = public as $$
declare l public.app_auction_lots; a public.app_auctions; me public.app_profiles;
  my_name text; prev_leader uuid; prev_price integer; min_next integer;
  top1_user uuid; top1_max integer; top2_max integer; new_price integer; t1name text;
begin
  select * into me from public.app_profiles where id = auth.uid();
  if not found then raise exception 'Entre na sua conta para dar lances.'; end if;
  if me.role in ('admin', 'owner') then raise exception 'A loja e a equipe não podem dar lances.'; end if;
  perform public.app_check_restricted();
  select * into l from public.app_auction_lots where id = p_lot for update;
  if not found then raise exception 'Lote não encontrado.'; end if;
  select * into a from public.app_auctions where id = l.auction_id;
  if l.status <> 'ao_vivo' or a.status <> 'ao_vivo' then raise exception 'Este lote não está recebendo lances.'; end if;
  if now() < l.opens_at then raise exception 'O lote ainda vai começar.'; end if;
  if now() >= l.ends_at then raise exception 'O tempo deste lote acabou.'; end if;

  my_name := coalesce(nullif(me.trainer_name, ''), me.name, 'Treinador');
  prev_leader := l.leader_id;
  prev_price := l.current_cents;
  min_next := case when l.current_cents is null then l.start_cents else l.current_cents + l.increment_cents end;

  if prev_leader = me.id then
    if p_max_cents <= coalesce((select max_cents from public.app_auction_maxbids where lot_id = l.id and user_id = me.id), 0) then
      raise exception 'Você já está vencendo. Para aumentar seu lance máximo, informe um valor maior.'; end if;
  elsif p_max_cents < min_next then
    raise exception 'O lance mínimo agora é %.', public.app_brl(min_next);
  end if;

  insert into public.app_auction_maxbids (lot_id, user_id, max_cents, updated_at) values (l.id, me.id, p_max_cents, now())
    on conflict (lot_id, user_id) do update set max_cents = excluded.max_cents, updated_at = now();

  -- quem tem o maior máximo vence; empate: quem chegou primeiro
  select user_id, max_cents into top1_user, top1_max from public.app_auction_maxbids
    where lot_id = l.id order by max_cents desc, updated_at asc limit 1;
  select max_cents into top2_max from public.app_auction_maxbids
    where lot_id = l.id and user_id <> top1_user order by max_cents desc, updated_at asc limit 1;
  new_price := case when top2_max is null then greatest(l.start_cents, coalesce(prev_price, l.start_cents))
                    else least(top1_max, top2_max + l.increment_cents) end;
  new_price := greatest(new_price, coalesce(prev_price, l.start_cents));
  select coalesce(nullif(trainer_name, ''), name, 'Treinador') into t1name from public.app_profiles where id = top1_user;

  if top1_user <> me.id then
    -- o lance foi coberto pelo lance máximo de outra pessoa
    insert into public.app_auction_bids (lot_id, user_id, user_name, amount_cents, auto) values (l.id, me.id, my_name, p_max_cents, false);
    insert into public.app_auction_bids (lot_id, user_id, user_name, amount_cents, auto) values (l.id, top1_user, t1name, new_price, true);
  elsif prev_leader is distinct from me.id or prev_price is distinct from new_price then
    insert into public.app_auction_bids (lot_id, user_id, user_name, amount_cents, auto) values (l.id, me.id, my_name, new_price, false);
  end if;

  update public.app_auction_lots set
    current_cents = new_price, leader_id = top1_user, leader_name = t1name,
    bids_count = (select count(*) from public.app_auction_bids where lot_id = l.id),
    ends_at = case when ends_at - now() < make_interval(secs => a.extend_seconds) then now() + make_interval(secs => a.extend_seconds) else ends_at end
    where id = l.id;

  if prev_leader is not null and prev_leader <> top1_user then
    perform public.app_notify(prev_leader, 'Seu lance foi superado',
      l.name || ': agora está ' || public.app_brl(new_price) || '. Corre!', '/leilao/' || l.auction_id);
  end if;

  return jsonb_build_object('leading', top1_user = me.id, 'current_cents', new_price, 'max_cents', p_max_cents);
end $$;
grant execute on function public.app_auction_bid(uuid, integer) to authenticated;

-- Loja: começar agora, pular o lote ao vivo, encerrar
create or replace function public.app_auction_control(p_auction uuid, p_action text) returns void
language plpgsql security definer set search_path = public as $$
declare a public.app_auctions;
begin
  if not public.app_is_admin() then raise exception 'Apenas a loja pode controlar o leilão.'; end if;
  select * into a from public.app_auctions where id = p_auction for update;
  if not found then raise exception 'Leilão não encontrado.'; end if;
  if p_action = 'iniciar' then
    if not exists (select 1 from public.app_auction_lots where auction_id = a.id and status = 'aguardando') then
      raise exception 'Cadastre pelo menos um lote.'; end if;
    update public.app_auctions set status = 'agendado', starts_at = now(), updated_at = now() where id = a.id;
  elsif p_action = 'pular' then
    -- encerra o lote atual na hora (com o vencedor atual, se houver)
    update public.app_auction_lots set ends_at = now() where auction_id = a.id and status = 'ao_vivo';
  elsif p_action = 'encerrar' then
    update public.app_auction_lots set ends_at = now() where auction_id = a.id and status = 'ao_vivo';
    perform public.app_auction_tick(a.id);
    update public.app_auction_lots set status = 'cancelado' where auction_id = a.id and status in ('aguardando', 'ao_vivo');
    update public.app_auctions set status = 'encerrado', updated_at = now() where id = a.id;
    return;
  elsif p_action = 'cancelar' then
    update public.app_auction_lots set status = 'cancelado' where auction_id = a.id and status in ('aguardando', 'ao_vivo');
    update public.app_auctions set status = 'cancelado', updated_at = now() where id = a.id;
    return;
  else
    raise exception 'Ação inválida.';
  end if;
  perform public.app_auction_tick(a.id);
end $$;
grant execute on function public.app_auction_control(uuid, text) to authenticated;

-- Vencedor escolhe a entrega e o pagamento: cria o pedido no site (origem "auction").
-- p_shipping: pickup (retirada na loja) | delivery (entrega em mãos) | card_stack (Pilha) | to_define (Correios/definir depois)
-- p_payment: pix | card
create or replace function public.app_auction_checkout(p_lot uuid, p_shipping text, p_payment text) returns uuid
language plpgsql security definer set search_path = public as $$
declare l public.app_auction_lots; a public.app_auctions; me public.app_profiles; oid uuid; ship_label text; pay_label text;
begin
  select * into me from public.app_profiles where id = auth.uid();
  if not found then raise exception 'Entre na sua conta.'; end if;
  select * into l from public.app_auction_lots where id = p_lot for update;
  if not found or l.leader_id is distinct from me.id or l.status <> 'vendido' then raise exception 'Arremate não encontrado.'; end if;
  if l.order_id is not null then return l.order_id; end if;
  select * into a from public.app_auctions where id = l.auction_id;
  if p_shipping not in ('pickup', 'delivery', 'card_stack', 'to_define') then raise exception 'Escolha a forma de entrega.'; end if;
  if p_payment not in ('pix', 'card') then raise exception 'Escolha a forma de pagamento.'; end if;
  ship_label := case p_shipping when 'pickup' then 'Retirada na loja' when 'delivery' then 'Entrega em mãos'
                  when 'card_stack' then 'Pilha (junta com outros pedidos)' else 'Correios / definir depois' end;
  pay_label := case p_payment when 'pix' then 'Pix' else 'Cartão' end;

  insert into public.orders (user_id, status, origin, payment_method, shipping_method, schedule_kind,
      shipping_cost_cents, subtotal_cents, total_cents, recipient_name, phone, email,
      cep, street, number, neighborhood, city, state, notes)
    values (me.id, 'pending', 'auction', case p_payment when 'pix' then 'pix' else 'mercadopago_card' end,
      case p_shipping when 'pickup' then 'arrange' when 'delivery' then 'arrange' else p_shipping end,
      case p_shipping when 'pickup' then 'pickup' when 'delivery' then 'delivery' end,
      0, l.current_cents, l.current_cents, coalesce(nullif(me.name, ''), me.trainer_name), null, me.email,
      '00000000', 'A combinar', 'S/N', 'A combinar', 'Aracaju', 'SE',
      'Leilão pelo app – ' || a.title || ' – Lote ' || l.seq || ': ' || l.name || '. Entrega: ' || ship_label || '. Pagamento: ' || pay_label || '.')
    returning id into oid;
  insert into public.order_items (order_id, card_id, card_name, card_image, collection, card_number, quantity, unit_price_cents)
    values (oid, 'app-auction:' || l.id, l.name, l.photos[1], 'Leilão pelo app', '1', 1, l.current_cents);
  -- o telefone entra só depois do insert: com telefone no insert, o gatilho do site
  -- (sync_auction_order_contact) trocaria o dono do pedido pela conta dona daquele número,
  -- e o telefone do app é digitado livremente pelo cliente.
  update public.orders set phone = coalesce(phone, nullif(me.phone, '')) where id = oid;
  update public.app_auction_lots set order_id = oid, finalized_at = now() where id = l.id;
  perform public.app_notify_staff('Arremate finalizado', coalesce(nullif(me.trainer_name, ''), me.name) || ' escolheu ' || ship_label || ' / ' || pay_label || ' para ' || l.name, '/admin/leiloes');
  return oid;
end $$;
grant execute on function public.app_auction_checkout(uuid, text, text) to authenticated;

-- Loja: repassar o lote para o 2º colocado (quando o vencedor não paga)
create or replace function public.app_auction_second_chance(p_lot uuid) returns void
language plpgsql security definer set search_path = public as $$
declare l public.app_auction_lots; a public.app_auctions; nxt record;
begin
  if not public.app_is_admin() then raise exception 'Apenas a loja pode fazer isso.'; end if;
  select * into l from public.app_auction_lots where id = p_lot for update;
  if not found or l.status <> 'vendido' then raise exception 'Lote não arrematado.'; end if;
  if l.order_id is not null then raise exception 'O vencedor já finalizou: cancele o pedido no site antes.'; end if;
  select * into a from public.app_auctions where id = l.auction_id;
  select b.user_id, b.user_name, max(b.amount_cents) as amount into nxt
    from public.app_auction_bids b
    where b.lot_id = l.id and b.user_id is not null and b.user_id <> l.leader_id
    group by b.user_id, b.user_name order by amount desc limit 1;
  if nxt.user_id is null then raise exception 'Não há segundo colocado.'; end if;
  update public.app_auction_lots set leader_id = nxt.user_id, leader_name = nxt.user_name, current_cents = nxt.amount,
    pay_until = now() + make_interval(hours => a.payment_hours) where id = l.id;
  perform public.app_notify(nxt.user_id, 'O lote é seu! 🎉',
    l.name || ' por ' || public.app_brl(nxt.amount) || ' (o 1º colocado desistiu). Escolha a entrega e pague em até ' || a.payment_hours || 'h.', '/arremates');
end $$;
grant execute on function public.app_auction_second_chance(uuid) to authenticated;

-- As fotos dos lotes vão na pasta pública trade-photos (pasta do usuário da loja), como as fotos de troca.
