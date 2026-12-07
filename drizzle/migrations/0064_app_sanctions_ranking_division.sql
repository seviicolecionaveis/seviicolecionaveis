-- =====================================================================
-- Migração v1.6: punições e divisão obrigatória em torneio de ranking
-- Rode uma vez no Lovable (migração). Pode rodar de novo sem estragar nada.
-- Nada aqui apaga dados. As punições só valem no app: não bloqueiam o login nem o site.
-- =====================================================================

-- ---------- Punições (só valem no app; não bloqueiam o login nem o site) ----------
create table if not exists public.app_sanctions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  kind text not null check (kind in ('advertencia', 'suspensao', 'banimento')),
  reason text not null,
  until timestamptz,                      -- fim da suspensão (nulo na advertência e no banimento)
  created_by uuid references auth.users on delete set null,
  created_by_name text not null default '',
  created_at timestamptz not null default now(),
  revoked_at timestamptz,
  revoked_by_name text
);
create index if not exists app_sanctions_user on public.app_sanctions (user_id, created_at desc);
alter table public.app_sanctions enable row level security;
drop policy if exists "punicao: usuario e loja veem" on public.app_sanctions;
create policy "punicao: usuario e loja veem" on public.app_sanctions for select using (user_id = auth.uid() or public.app_is_admin());
-- criar e revogar só pelas funções abaixo

-- suspensão em vigor ou banimento ativo
create or replace function public.app_is_restricted(p_user uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.app_sanctions s
    where s.user_id = p_user and s.revoked_at is null
      and (s.kind = 'banimento' or (s.kind = 'suspensao' and s.until > now())));
$$;
create or replace function public.app_is_banned(p_user uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.app_sanctions s
    where s.user_id = p_user and s.revoked_at is null and s.kind = 'banimento');
$$;
grant execute on function public.app_is_restricted(uuid) to authenticated;
grant execute on function public.app_is_banned(uuid) to authenticated;

create or replace function public.app_check_restricted() returns void
language plpgsql stable security definer set search_path = public as $$
declare s public.app_sanctions;
begin
  select * into s from public.app_sanctions
    where user_id = auth.uid() and revoked_at is null
      and (kind = 'banimento' or (kind = 'suspensao' and until > now()))
    order by created_at desc limit 1;
  if found then
    if s.kind = 'banimento' then
      raise exception 'Sua conta foi banida das funções do app pela loja. Motivo: %', s.reason;
    else
      raise exception 'Sua conta está suspensa até %. Motivo: %', to_char(s.until at time zone 'America/Bahia', 'DD/MM/YYYY HH24:MI'), s.reason;
    end if;
  end if;
end $$;

create or replace function public.app_block_restricted() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not public.app_is_admin() then perform public.app_check_restricted(); end if;
  return new;
end $$;
drop trigger if exists app_restrict_trade_items on public.app_trade_items;
create trigger app_restrict_trade_items before insert on public.app_trade_items
  for each row execute function public.app_block_restricted();
drop trigger if exists app_restrict_deals on public.app_trade_deals;
create trigger app_restrict_deals before insert on public.app_trade_deals
  for each row execute function public.app_block_restricted();
drop trigger if exists app_restrict_buy_offers on public.app_buy_offers;
create trigger app_restrict_buy_offers before insert on public.app_buy_offers
  for each row execute function public.app_block_restricted();

-- cartas de troca de quem foi banido somem para os outros
drop policy if exists "trocas: todos veem" on public.app_trade_items;
create policy "trocas: todos veem" on public.app_trade_items for select to authenticated
  using (user_id = auth.uid() or public.app_is_admin() or not public.app_is_banned(user_id));

create or replace function public.app_sanction(p_user uuid, p_kind text, p_reason text, p_days integer default null)
returns public.app_sanctions language plpgsql security definer set search_path = public as $$
declare me public.app_profiles; target public.app_profiles; s public.app_sanctions; msg text;
begin
  if not public.app_is_admin() then raise exception 'Apenas a loja pode aplicar punições.'; end if;
  select * into me from public.app_profiles where id = auth.uid();
  select * into target from public.app_profiles where id = p_user;
  if not found then raise exception 'Usuário não encontrado.'; end if;
  if target.role in ('admin', 'owner') then raise exception 'Não é possível punir a loja ou a equipe.'; end if;
  if p_kind not in ('advertencia', 'suspensao', 'banimento') then raise exception 'Tipo de punição inválido.'; end if;
  if coalesce(trim(p_reason), '') = '' then raise exception 'Escreva o motivo.'; end if;
  if p_kind = 'suspensao' and coalesce(p_days, 0) < 1 then raise exception 'Informe por quantos dias.'; end if;
  insert into public.app_sanctions (user_id, kind, reason, until, created_by, created_by_name)
    values (p_user, p_kind, trim(p_reason),
            case when p_kind = 'suspensao' then now() + make_interval(days => p_days) end,
            auth.uid(), coalesce(nullif(me.trainer_name, ''), me.name, 'Loja'))
    returning * into s;
  msg := case p_kind
    when 'advertencia' then 'Você recebeu uma advertência da loja. Motivo: ' || s.reason
    when 'suspensao' then 'Sua conta foi suspensa por ' || p_days || ' dia(s): sem trocas, leilões, inscrições em torneio e vendas para a loja. Motivo: ' || s.reason
    else 'Sua conta foi banida das funções do app (trocas, leilões, torneios e vendas para a loja). Motivo: ' || s.reason end;
  perform public.app_notify(p_user,
    case p_kind when 'advertencia' then 'Advertência da loja' when 'suspensao' then 'Conta suspensa' else 'Conta banida do app' end,
    msg, '/configuracoes');
  return s;
end $$;
grant execute on function public.app_sanction(uuid, text, text, integer) to authenticated;

create or replace function public.app_revoke_sanction(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare me public.app_profiles; s public.app_sanctions;
begin
  if not public.app_is_admin() then raise exception 'Apenas a loja pode revogar punições.'; end if;
  select * into me from public.app_profiles where id = auth.uid();
  update public.app_sanctions set revoked_at = now(), revoked_by_name = coalesce(nullif(me.trainer_name, ''), me.name, 'Loja')
    where id = p_id and revoked_at is null returning * into s;
  if found and s.kind <> 'advertencia' then
    perform public.app_notify(s.user_id, 'Punição retirada', 'A loja retirou sua ' || case s.kind when 'suspensao' then 'suspensão' else 'restrição' end || '. Bem-vindo de volta!', '/configuracoes');
  end if;
end $$;
grant execute on function public.app_revoke_sanction(uuid) to authenticated;

-- ---------- Inscrição em torneio: punição e data de nascimento ----------
create or replace function public.app_register_tournament(p_tournament uuid, p_deck text)
returns public.app_registrations language plpgsql security definer set search_path = public as $$
declare t public.app_tournaments; prof public.app_profiles; total integer; r public.app_registrations;
begin
  select * into prof from public.app_profiles where id = auth.uid();
  if not found then raise exception 'Entre na sua conta para continuar.'; end if;
  select * into t from public.app_tournaments where id = p_tournament for update;
  if not found then raise exception 'Torneio não encontrado.'; end if;
  if t.status <> 'inscricoes' then raise exception 'As inscrições deste torneio estão encerradas.'; end if;
  perform public.app_check_restricted();
  if t.ranking and prof.birth_date is null then
    raise exception 'Este torneio vale ranking: coloque sua data de nascimento no cadastro para definir sua divisão.'; end if;
  if exists (select 1 from public.app_registrations where tournament_id = t.id and user_id = prof.id) then
    raise exception 'Você já está inscrito.'; end if;
  select count(*) into total from public.app_registrations where tournament_id = t.id;
  if total >= t.max_players then raise exception 'Torneio lotado.'; end if;
  insert into public.app_registrations (tournament_id, user_id, player_name, deck, division)
    values (t.id, prof.id, coalesce(nullif(prof.trainer_name, ''), prof.name), nullif(p_deck, ''), public.app_division(prof.birth_date, t.date))
    returning * into r;
  return r;
end $$;
