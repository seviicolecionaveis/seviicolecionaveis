-- =====================================================================
-- OPCIONAL – Usar o MESMO estoque de cartas do site seviicolecionaveis.com.br
--
-- Use somente se o app estiver apontando para o mesmo projeto Supabase do site.
-- Assim, carta vendida no app sai do estoque do site e vice-versa.
--
-- Rode DEPOIS de schema.sql (e de novo sempre que rodar o schema.sql). Antes, peça para quem cuida do site conferir:
--   * a tabela de cartas do site se chama public.cards e tem uma coluna id (chave primária);
--   * as colunas usadas abaixo existem com estes nomes:
--     name, card_number, collection, language, finish, condition, stock,
--     event_reserved, base_price_cents, image, category, pokemon_type, created_at.
--   * a tabela de lacrados do site se chama public.sealed_products, com as colunas
--     id, title, description, price_cents, stock, images, active, is_preorder, release_date,
--     product_type, collection, language, condition, created_at.
--   * a tabela de acessórios do site se chama public.accessories, com as colunas
--     id, title, description, category, price_cents, stock, images, active, variants (jsonb), created_at;
--     cada variação (cor/modelo) vira um item separado no app.
--   * a tabela de videogames do site se chama public.videogames, com as colunas
--     id, title, description, platform, condition, region, includes_box, price_cents, stock, images, active, created_at.
--   * (opcional) public.profiles com user_id: nome, telefone e CPF do cadastro do site são
--     copiados para o perfil do app quando o perfil do app ainda estiver em branco.
-- Cartas sem preço no site ficam fora da venda (o site também não deixa comprá-las).
-- Os demais produtos (ímãs e itens extras) continuam em app_products
-- e são cadastrados pelo painel da loja dentro do app.
-- =====================================================================

create or replace view public.app_catalog as
  select id::text as id, kind, name, image, price_cents, stock, description, collection, number,
         language, finish, condition, card_type, pokemon_type, created_at, preorder, release_date, reservable
  from public.app_products
  union all
  select 'site-' || c.id::text, 'carta', c.name, c.image, coalesce(c.base_price_cents, 0),
         greatest(coalesce(c.stock, 0) - coalesce(c.event_reserved, 0), 0), null,
         c.collection::text, c.card_number::text, c.language::text, c.finish::text, coalesce(c.condition::text, 'NM'),
         coalesce(c.category::text, 'Pokémon'), c.pokemon_type::text, c.created_at, false, null::date, false
  from public.cards c
  where c.base_price_cents is not null
  union all
  select 'site-l-' || s.id::text, 'lacrado', s.title, s.images[1], coalesce(s.price_cents, 0),
         greatest(coalesce(s.stock, 0), 0),
         concat_ws(E'\n\n', nullif(concat_ws(' • ', s.product_type, s.language), ''), s.description),
         s.collection::text, null, s.language::text, null, s.condition::text, null, null, s.created_at,
         coalesce(s.is_preorder, false), s.release_date, false
  from public.sealed_products s
  where coalesce(s.active, true) and s.price_cents is not null
  union all
  select 'site-a-' || a.id::text, 'acessorio', a.title, a.images[1], coalesce(a.price_cents, 0),
         greatest(coalesce(a.stock, 0), 0), concat_ws(E'\n\n', a.category, a.description),
         a.category::text, null, null, null, null, null, null, a.created_at, false, null::date, false
  from public.accessories a
  where coalesce(a.active, true) and a.price_cents is not null
    and jsonb_array_length(coalesce(nullif(a.variants, 'null'::jsonb), '[]'::jsonb)) = 0
  union all
  select 'site-a-' || a.id::text || '.' || (v->>'id'), 'acessorio', a.title || ' – ' || (v->>'name'),
         coalesce(v->'images'->>0, a.images[1]), coalesce((v->>'price_cents')::int, a.price_cents, 0),
         greatest(coalesce((v->>'stock')::int, 0), 0), concat_ws(E'\n\n', a.category, a.description),
         a.category::text, null, null, null, null, null, null, a.created_at, false, null::date, false
  from public.accessories a
  cross join lateral jsonb_array_elements(coalesce(nullif(a.variants, 'null'::jsonb), '[]'::jsonb)) v
  where coalesce(a.active, true) and coalesce((v->>'price_cents')::int, a.price_cents) is not null
  union all
  select 'site-v-' || g.id::text, 'videogame', g.title, g.images[1], coalesce(g.price_cents, 0),
         greatest(coalesce(g.stock, 0), 0),
         concat_ws(E'\n\n', nullif(concat_ws(' • ', g.platform, g.condition, g.region,
           case when g.includes_box then 'com caixa' when g.includes_box = false then 'sem caixa' end), ''), g.description),
         g.platform::text, null, null, null, g.condition::text, null, null, g.created_at, false, null::date, false
  from public.videogames g
  where coalesce(g.active, true) and g.price_cents is not null;
grant select on public.app_catalog to anon, authenticated;

create or replace function public.app_take_stock(p_id text, p_qty integer)
returns jsonb language plpgsql security definer set search_path = public as $$
declare p public.app_products; c record; vid text; vr jsonb;
begin
  if p_id like 'site-a-%' then
    select * into c from public.accessories where id::text = substr(p_id, 8, 36) for update;
    if not found then raise exception 'Um item do carrinho não está mais disponível.'; end if;
    if length(p_id) > 43 then
      vid := substr(p_id, 45);
      select v into vr from jsonb_array_elements(c.variants) v where v->>'id' = vid;
      if vr is null then raise exception 'Um item do carrinho não está mais disponível.'; end if;
      if coalesce((vr->>'stock')::int, 0) < p_qty then
        raise exception 'Estoque insuficiente para "% – %".', c.title, vr->>'name'; end if;
      update public.accessories set variants = (
        select jsonb_agg(case when v->>'id' = vid then jsonb_set(v, '{stock}', to_jsonb((v->>'stock')::int - p_qty)) else v end)
        from jsonb_array_elements(c.variants) v) where id = c.id;
      return jsonb_build_object('name', c.title || ' – ' || (vr->>'name'),
        'price_cents', coalesce((vr->>'price_cents')::int, c.price_cents),
        'image', coalesce(vr->'images'->>0, c.images[1]), 'detail', coalesce(c.category, 'acessório'));
    end if;
    if coalesce(c.stock, 0) < p_qty then raise exception 'Estoque insuficiente para "%".', c.title; end if;
    update public.accessories set stock = stock - p_qty where id = c.id;
    return jsonb_build_object('name', c.title, 'price_cents', c.price_cents, 'image', c.images[1],
      'detail', coalesce(c.category, 'acessório'));
  end if;
  if p_id like 'site-v-%' then
    select * into c from public.videogames where id::text = substr(p_id, 8) for update;
    if not found then raise exception 'Um item do carrinho não está mais disponível.'; end if;
    if coalesce(c.stock, 0) < p_qty then raise exception 'Estoque insuficiente para "%".', c.title; end if;
    update public.videogames set stock = stock - p_qty where id = c.id;
    return jsonb_build_object('name', c.title, 'price_cents', c.price_cents, 'image', c.images[1],
      'detail', concat_ws(' • ', c.platform, c.condition));
  end if;
  if p_id like 'site-l-%' then
    select * into c from public.sealed_products where id::text = substr(p_id, 8) for update;
    if not found then raise exception 'Um item do carrinho não está mais disponível.'; end if;
    if coalesce(c.stock, 0) < p_qty then raise exception 'Estoque insuficiente para "%".', c.title; end if;
    update public.sealed_products set stock = stock - p_qty where id = c.id;
    return jsonb_build_object('name', c.title, 'price_cents', c.price_cents, 'image', c.images[1],
      'detail', coalesce(c.product_type, 'lacrado'), 'preorder', coalesce(c.is_preorder, false));
  end if;
  if p_id like 'site-%' then
    select * into c from public.cards where id::text = substr(p_id, 6) for update;
    if not found then raise exception 'Um item do carrinho não está mais disponível.'; end if;
    if coalesce(c.stock, 0) - coalesce(c.event_reserved, 0) < p_qty then
      raise exception 'Estoque insuficiente para "%".', c.name; end if;
    update public.cards set stock = stock - p_qty where id = c.id;
    return jsonb_build_object('name', c.name, 'price_cents', c.base_price_cents, 'image', c.image, 'detail',
      concat_ws(' • ', split_part(c.collection, ' - ', 1), '#' || c.card_number, c.language, c.finish, c.condition));
  end if;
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
declare vid text;
begin
  if p_id like 'site-a-%' then
    if length(p_id) > 43 then
      vid := substr(p_id, 45);
      update public.accessories a set variants = (
        select jsonb_agg(case when v->>'id' = vid then jsonb_set(v, '{stock}', to_jsonb(coalesce((v->>'stock')::int, 0) + p_qty)) else v end)
        from jsonb_array_elements(a.variants) v) where id::text = substr(p_id, 8, 36);
    else
      update public.accessories set stock = stock + p_qty where id::text = substr(p_id, 8, 36);
    end if;
  elsif p_id like 'site-v-%' then
    update public.videogames set stock = stock + p_qty where id::text = substr(p_id, 8);
  elsif p_id like 'site-l-%' then
    update public.sealed_products set stock = stock + p_qty where id::text = substr(p_id, 8);
  elsif p_id like 'site-%' then
    update public.cards set stock = stock + p_qty where id::text = substr(p_id, 6);
  else
    update public.app_products set stock = stock + p_qty where id::text = p_id;
  end if;
end $$;

revoke execute on function public.app_take_stock(text, integer) from anon, authenticated, public;
revoke execute on function public.app_return_stock(text, integer) from anon, authenticated, public;

-- ---------- Mesmo login: completa o perfil do app com o cadastro do site ----------
-- Lê public.profiles do site como jsonb, então funciona mesmo que os nomes das colunas variem.
do $$
begin
  if to_regclass('public.profiles') is not null then
    update public.app_profiles ap set
      name  = case when coalesce(ap.name, '') = '' then coalesce(sp->>'full_name', sp->>'name', sp->>'nome', '') else ap.name end,
      phone = case when coalesce(ap.phone, '') = '' then coalesce(sp->>'phone', sp->>'whatsapp', sp->>'telefone', '') else ap.phone end,
      cpf   = coalesce(ap.cpf, nullif(sp->>'cpf', ''))
    from (select (to_jsonb(p)->>'user_id')::uuid as uid, to_jsonb(p) as sp from public.profiles p) site
    where site.uid = ap.id;
  end if;
exception when others then
  raise notice 'Não foi possível copiar os dados de public.profiles: %', sqlerrm;
end $$;
