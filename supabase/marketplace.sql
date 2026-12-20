-- CODEFIRE card marketplace. Additive schema; safe to run more than once.
create table if not exists public.market_card_catalog (
  art text primary key,
  rarity text not null check (rarity in ('BASIC','COMMON','UNCOMMON','RARE','LEGENDARY')),
  shop_price integer not null check (shop_price between 1 and 50000),
  enabled boolean not null default true,
  curator_enabled boolean not null default true
);

-- Existing CODEFIRE projects already have this catalog; add the curator flag in place.
alter table public.market_card_catalog add column if not exists curator_enabled boolean not null default true;

insert into public.market_card_catalog (art, rarity, shop_price, curator_enabled) values
  ('ashen-spire','LEGENDARY',240,false), ('hollow-king','LEGENDARY',240,false), ('solar-guardian','LEGENDARY',240,false),
  ('moonfall-keep','RARE',150,false), ('last-stand','RARE',150,false), ('crimson-bonsai','RARE',150,false), ('ember-saint','RARE',150,false), ('deepstone-grotto','RARE',150,false),
  ('magma-river','UNCOMMON',85,true), ('starbloom-tree','UNCOMMON',85,true), ('cosmic-silhouette','UNCOMMON',85,true), ('blue-hour-galaxy','UNCOMMON',85,true),
  ('last-light','COMMON',45,true), ('ivy-window','COMMON',45,true), ('western-solitude','BASIC',20,true)
on conflict (art) do update set rarity = excluded.rarity, shop_price = excluded.shop_price, enabled = true, curator_enabled = excluded.curator_enabled;

create table if not exists public.player_card_listings (
  id uuid primary key default gen_random_uuid(),
  seller_id uuid not null references auth.users(id) on delete cascade,
  card_json jsonb not null check (jsonb_typeof(card_json) = 'object'),
  price integer not null check (price between 1 and 50000),
  status text not null default 'active' check (status in ('active','sold','cancelled')),
  buyer_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  sold_at timestamptz
);
create index if not exists player_card_listings_live_idx on public.player_card_listings(created_at desc) where status = 'active';
create unique index if not exists player_card_listings_one_active_card_idx
  on public.player_card_listings(seller_id, (card_json->>'id')) where status = 'active';

-- Return previously listed Legendary cards to their owners and withdraw the offers.
do $$
declare v_listing record; v_save jsonb; v_card_id text; v_art text;
begin
  for v_listing in
    select id, seller_id, card_json from public.player_card_listings
    where status = 'active' and upper(card_json->>'rarity') = 'LEGENDARY'
    order by seller_id, id for update
  loop
    select save_json into v_save from public.player_saves where user_id = v_listing.seller_id for update;
    if found then
      v_card_id := v_listing.card_json->>'id';
      v_art := v_listing.card_json->>'art';
      if not exists(select 1 from jsonb_array_elements(coalesce(v_save->'cards','[]'::jsonb)) as owned(item) where item->>'id' = v_card_id) then
        v_save := jsonb_set(v_save, '{cards}', coalesce(v_save->'cards','[]'::jsonb) || jsonb_build_array(v_listing.card_json), true);
      end if;
      if v_art is not null and not coalesce((v_save->'unlockedArtIds') ? v_art, false) then
        v_save := jsonb_set(v_save, '{unlockedArtIds}', coalesce(v_save->'unlockedArtIds','[]'::jsonb) || jsonb_build_array(v_art), true);
      end if;
      update public.player_saves set save_json = v_save, updated_at = now() where user_id = v_listing.seller_id;
      update public.player_card_listings set status = 'cancelled' where id = v_listing.id;
    end if;
  end loop;
end;
$$;

create table if not exists public.daily_card_claims (
  user_id uuid not null references auth.users(id) on delete cascade,
  claim_date date not null,
  card_json jsonb not null check (jsonb_typeof(card_json) = 'object'),
  claimed_at timestamptz not null default now(),
  primary key (user_id, claim_date)
);

create table if not exists public.daily_shop_purchases (
  user_id uuid not null references auth.users(id) on delete cascade,
  purchase_date date not null,
  slot smallint not null check (slot between 0 and 3),
  purchased_at timestamptz not null default now(),
  primary key (user_id, purchase_date, slot)
);

alter table public.market_card_catalog enable row level security;
alter table public.player_card_listings enable row level security;
alter table public.daily_card_claims enable row level security;
alter table public.daily_shop_purchases enable row level security;

revoke all on public.market_card_catalog, public.player_card_listings, public.daily_card_claims, public.daily_shop_purchases from anon, authenticated;
grant select on public.market_card_catalog, public.player_card_listings to anon, authenticated;
drop policy if exists "Market catalog is public" on public.market_card_catalog;
create policy "Market catalog is public" on public.market_card_catalog for select to anon, authenticated using (enabled);
drop policy if exists "Active card listings are public" on public.player_card_listings;
drop policy if exists "Active non-legendary card listings are public" on public.player_card_listings;
create policy "Active non-legendary card listings are public" on public.player_card_listings for select to anon, authenticated
  using (status = 'active' and upper(coalesce(card_json->>'rarity','')) in ('BASIC','COMMON','UNCOMMON','RARE'));

create or replace function public.market_list_card(p_card_id text, p_price integer)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_save jsonb;
  v_card jsonb;
  v_cards jsonb;
  v_listing_id uuid;
begin
  if v_uid is null then raise exception 'Sign in to list a card.'; end if;
  if p_price < 1 or p_price > 50000 then raise exception 'Price must be between 1 and 50000 coins.'; end if;
  select save_json into v_save from public.player_saves where user_id = v_uid for update;
  if not found then raise exception 'Your cloud save is not ready. Sign in again and retry.'; end if;
  select item into v_card from jsonb_array_elements(coalesce(v_save->'cards','[]'::jsonb)) as cards(item) where item->>'id' = p_card_id limit 1;
  if v_card is null then raise exception 'That card is no longer in your collection.'; end if;
  if upper(v_card->>'rarity') = 'LEGENDARY' then raise exception 'Legendary cards are excluded from the player market.'; end if;
  if not exists (select 1 from public.market_card_catalog where art = v_card->>'art' and rarity = v_card->>'rarity' and enabled) then
    raise exception 'This card design is not available in the current market.';
  end if;
  select coalesce(jsonb_agg(item), '[]'::jsonb) into v_cards
    from jsonb_array_elements(coalesce(v_save->'cards','[]'::jsonb)) as cards(item)
    where item->>'id' <> p_card_id;
  insert into public.player_card_listings(seller_id, card_json, price) values(v_uid, v_card, p_price) returning id into v_listing_id;
  update public.player_saves set save_json = jsonb_set(v_save, '{cards}', v_cards, true), updated_at = now() where user_id = v_uid;
  return v_listing_id;
end;
$$;

create or replace function public.market_cancel_card(p_listing_id uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_listing public.player_card_listings%rowtype; v_save jsonb;
begin
  if v_uid is null then raise exception 'Sign in to manage your listings.'; end if;
  select * into v_listing from public.player_card_listings where id = p_listing_id for update;
  if not found or v_listing.status <> 'active' then return false; end if;
  if v_listing.seller_id <> v_uid then raise exception 'Only the seller can cancel this listing.'; end if;
  select save_json into v_save from public.player_saves where user_id = v_uid for update;
  if not found then raise exception 'Your cloud save is not ready.'; end if;
  if not exists(select 1 from jsonb_array_elements(coalesce(v_save->'cards','[]'::jsonb)) as owned(item) where item->>'id' = v_listing.card_json->>'id') then
    update public.player_saves set save_json = jsonb_set(v_save, '{cards}', coalesce(v_save->'cards','[]'::jsonb) || jsonb_build_array(v_listing.card_json), true), updated_at = now() where user_id = v_uid;
  end if;
  update public.player_card_listings set status = 'cancelled' where id = p_listing_id;
  return true;
end;
$$;

create or replace function public.market_buy_card(p_listing_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_listing public.player_card_listings%rowtype; v_save jsonb; v_seller_save jsonb; v_account record; v_buyer_found boolean := false; v_seller_found boolean := false; v_coins integer; v_cards jsonb; v_card_id text; v_art text;
begin
  if v_uid is null then raise exception 'Sign in to buy cards.'; end if;
  select * into v_listing from public.player_card_listings where id = p_listing_id for update;
  if not found or v_listing.status <> 'active' then raise exception 'That card listing is no longer available.'; end if;
  if upper(v_listing.card_json->>'rarity') = 'LEGENDARY' then raise exception 'Legendary cards are excluded from the player market.'; end if;
  if v_listing.seller_id = v_uid then raise exception 'You cannot buy your own listing.'; end if;
  -- Lock buyer and seller saves in deterministic order to avoid crossed-trade deadlocks.
  for v_account in
    select user_id, save_json from public.player_saves
    where user_id in (v_uid, v_listing.seller_id) order by user_id for update
  loop
    if v_account.user_id = v_uid then v_save := v_account.save_json; v_buyer_found := true;
    else v_seller_save := v_account.save_json; v_seller_found := true; end if;
  end loop;
  if not v_buyer_found then raise exception 'Your cloud save is not ready. Sign in again and retry.'; end if;
  if not v_seller_found then raise exception 'The seller account is not ready for card transfers.'; end if;
  v_coins := coalesce((v_save->>'coins')::integer, 0);
  if v_coins < v_listing.price then raise exception 'Not enough coins for this card.'; end if;
  v_cards := coalesce(v_save->'cards','[]'::jsonb);
  v_card_id := v_listing.card_json->>'id';
  v_art := v_listing.card_json->>'art';
  if exists (select 1 from jsonb_array_elements(v_cards) as owned(item) where item->>'id' = v_card_id) then raise exception 'This card is already in your collection.'; end if;
  if jsonb_array_length(v_cards) >= 500 then raise exception 'Your collection is full.'; end if;
  v_save := jsonb_set(v_save, '{cards}', v_cards || jsonb_build_array(v_listing.card_json), true);
  v_save := jsonb_set(v_save, '{coins}', to_jsonb(v_coins - v_listing.price), true);
  if not coalesce((v_save->'unlockedArtIds') ? v_art, false) then
    v_save := jsonb_set(v_save, '{unlockedArtIds}', coalesce(v_save->'unlockedArtIds','[]'::jsonb) || jsonb_build_array(v_art), true);
  end if;
  update public.player_saves set save_json = v_save, updated_at = now() where user_id = v_uid;
  v_seller_save := jsonb_set(v_seller_save, '{coins}', to_jsonb(coalesce((v_seller_save->>'coins')::integer, 0) + v_listing.price), true);
  update public.player_saves set save_json = v_seller_save, updated_at = now() where user_id = v_listing.seller_id;
  update public.player_card_listings set status = 'sold', buyer_id = v_uid, sold_at = now() where id = p_listing_id;
  return v_save;
end;
$$;

create or replace function public.get_daily_card_market()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_today date := (timezone('utc', now()))::date; v_uid uuid := auth.uid(); v_free jsonb; v_shop jsonb;
begin
  select jsonb_build_object('art', art, 'rarity', rarity, 'shop_price', shop_price)
    into v_free from public.market_card_catalog where enabled and curator_enabled and rarity in ('BASIC','COMMON','UNCOMMON') order by md5('free|' || art || v_today::text) limit 1;
  with stock as (
    select (row_number() over (order by md5('shop|' || art || v_today::text)) - 1)::smallint as slot, art, rarity, shop_price
    from public.market_card_catalog where enabled and curator_enabled and rarity in ('BASIC','COMMON','UNCOMMON')
  )
  select coalesce(jsonb_agg(jsonb_build_object('slot', stock.slot, 'art', stock.art, 'rarity', stock.rarity, 'price', stock.shop_price, 'seller', 'ARCADE CURATOR',
    'bought', exists(select 1 from public.daily_shop_purchases p where p.user_id = v_uid and p.purchase_date = v_today and p.slot = stock.slot)) order by stock.slot), '[]'::jsonb)
    into v_shop from stock where stock.slot < 4;
  return jsonb_build_object('date', v_today, 'free_card', v_free,
    'free_claimed', case when v_uid is null then false else exists(select 1 from public.daily_card_claims c where c.user_id = v_uid and c.claim_date = v_today) end,
    'shop', v_shop);
end;
$$;

create or replace function public.claim_free_daily_card()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_today date := (timezone('utc', now()))::date; v_save jsonb; v_card jsonb; v_inserted integer;
begin
  if v_uid is null then raise exception 'Sign in to claim the daily card.'; end if;
  select save_json into v_save from public.player_saves where user_id = v_uid for update;
  if not found then raise exception 'Your cloud save is not ready. Sign in again and retry.'; end if;
  select jsonb_build_object('id', 'daily-free-' || v_today::text || '-' || v_uid::text, 'rarity', rarity, 'format', 'ASCII', 'code', 'FREE' || to_char(v_today,'YYMMDD'), 'closeness', 100, 'pattern', 100, 'art', art, 'createdAt', (extract(epoch from now()) * 1000)::bigint)
    into v_card from public.market_card_catalog where enabled and curator_enabled and rarity in ('BASIC','COMMON','UNCOMMON') order by md5('free|' || art || v_today::text) limit 1;
  insert into public.daily_card_claims(user_id, claim_date, card_json) values(v_uid, v_today, v_card) on conflict do nothing;
  get diagnostics v_inserted = row_count;
  if v_inserted = 1 then
    if not exists(select 1 from jsonb_array_elements(coalesce(v_save->'cards','[]'::jsonb)) as owned(item) where item->>'id' = v_card->>'id') then
      v_save := jsonb_set(v_save, '{cards}', coalesce(v_save->'cards','[]'::jsonb) || jsonb_build_array(v_card), true);
    end if;
    if not coalesce((v_save->'unlockedArtIds') ? (v_card->>'art'), false) then
      v_save := jsonb_set(v_save, '{unlockedArtIds}', coalesce(v_save->'unlockedArtIds','[]'::jsonb) || jsonb_build_array(v_card->>'art'), true);
    end if;
    update public.player_saves set save_json = v_save, updated_at = now() where user_id = v_uid;
  else
    select card_json into v_card from public.daily_card_claims where user_id = v_uid and claim_date = v_today;
  end if;
  return jsonb_build_object('card', v_card, 'claimed_now', v_inserted = 1);
end;
$$;

create or replace function public.buy_daily_market_card(p_slot smallint)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_today date := (timezone('utc', now()))::date; v_art text; v_rarity text; v_price integer; v_save jsonb; v_coins integer; v_card jsonb; v_inserted integer;
begin
  if v_uid is null then raise exception 'Sign in to buy from the card market.'; end if;
  if p_slot < 0 or p_slot > 3 then raise exception 'That daily market slot is invalid.'; end if;
  select art, rarity, shop_price into v_art, v_rarity, v_price from (
      select row_number() over (order by md5('shop|' || art || v_today::text)) - 1 as slot, art, rarity, shop_price from public.market_card_catalog where enabled and curator_enabled and rarity in ('BASIC','COMMON','UNCOMMON')
  ) stock where slot = p_slot;
  if v_art is null then raise exception 'That market card is no longer available.'; end if;
  select save_json into v_save from public.player_saves where user_id = v_uid for update;
  if not found then raise exception 'Your cloud save is not ready. Sign in again and retry.'; end if;
  v_coins := coalesce((v_save->>'coins')::integer,0);
  if v_coins < v_price then raise exception 'Not enough coins for this card.'; end if;
  insert into public.daily_shop_purchases(user_id,purchase_date,slot) values(v_uid,v_today,p_slot) on conflict do nothing;
  get diagnostics v_inserted = row_count;
  if v_inserted <> 1 then raise exception 'You already bought this daily stock card.'; end if;
  v_card := jsonb_build_object('id','daily-shop-' || v_today::text || '-' || p_slot::text || '-' || v_uid::text,'rarity',v_rarity,'format','ASCII','code','SHOP' || to_char(v_today,'YYMMDD'),'closeness',100,'pattern',100,'art',v_art,'createdAt',(extract(epoch from now()) * 1000)::bigint);
  v_save := jsonb_set(v_save, '{cards}', coalesce(v_save->'cards','[]'::jsonb) || jsonb_build_array(v_card), true);
  v_save := jsonb_set(v_save, '{coins}', to_jsonb(v_coins - v_price), true);
  if not coalesce((v_save->'unlockedArtIds') ? v_art, false) then
    v_save := jsonb_set(v_save, '{unlockedArtIds}', coalesce(v_save->'unlockedArtIds','[]'::jsonb) || jsonb_build_array(v_art), true);
  end if;
  update public.player_saves set save_json = v_save, updated_at = now() where user_id = v_uid;
  return jsonb_build_object('card',v_card,'save',v_save);
end;
$$;

revoke all on function public.market_list_card(text,integer), public.market_cancel_card(uuid), public.market_buy_card(uuid), public.claim_free_daily_card(), public.buy_daily_market_card(smallint) from public, anon;
grant execute on function public.market_list_card(text,integer), public.market_cancel_card(uuid), public.market_buy_card(uuid), public.claim_free_daily_card(), public.buy_daily_market_card(smallint) to authenticated;
revoke all on function public.get_daily_card_market() from public;
grant execute on function public.get_daily_card_market() to anon, authenticated;

-- Realtime keeps player listings fresh across open game sessions where publication is available.
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'player_card_listings') then
    alter publication supabase_realtime add table public.player_card_listings;
  end if;
end $$;
