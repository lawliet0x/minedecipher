-- CODEFIRE online leaderboard schema
-- Run once in Supabase Dashboard -> SQL Editor -> New query.
create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text not null,
  avatar_url text,
  created_at timestamptz not null default now(),
  constraint username_format check (username ~ '^[A-Za-z0-9_]{3,18}$')
);

-- Usernames are case-insensitively unique (for example, CodeFire and codefire collide).
create unique index if not exists profiles_username_ci_idx on public.profiles (lower(username));

create table if not exists public.practice_clears (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  level integer not null check (level between 1 and 999),
  score integer not null check (score between 0 and 200),
  cleared_at timestamptz not null default now(),
  unique(user_id, level)
);

create table if not exists public.daily_scores (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  challenge_date date not null default (timezone('utc', now()))::date,
  score integer not null check (score between 0 and 200),
  submitted_at timestamptz not null default now(),
  unique(user_id, challenge_date)
);

-- Private account save, used to restore coins, cards, streak, codes and practice progress.
create table if not exists public.player_saves (
  user_id uuid primary key references auth.users(id) on delete cascade,
  save_json jsonb not null check (jsonb_typeof(save_json) = 'object'),
  updated_at timestamptz not null default now()
);

create index if not exists practice_clears_level_score_idx on public.practice_clears(level desc, score desc);
create index if not exists daily_scores_date_score_idx on public.daily_scores(challenge_date desc, score desc);

alter table public.profiles enable row level security;
alter table public.practice_clears enable row level security;
alter table public.daily_scores enable row level security;
alter table public.player_saves enable row level security;

revoke all on public.profiles, public.practice_clears, public.daily_scores from anon, authenticated;
revoke all on public.player_saves from anon, authenticated;
grant select on public.profiles, public.practice_clears, public.daily_scores to anon, authenticated;
grant update (username, avatar_url) on public.profiles to authenticated;
grant select, insert, update on public.player_saves to authenticated;

drop policy if exists "Public profiles are readable" on public.profiles;
create policy "Public profiles are readable" on public.profiles for select to anon, authenticated using (true);
drop policy if exists "Users update their own profile" on public.profiles;
create policy "Users update their own profile" on public.profiles for update to authenticated
  using ((select auth.uid()) = id) with check ((select auth.uid()) = id);
drop policy if exists "Practice clears are public" on public.practice_clears;
create policy "Practice clears are public" on public.practice_clears for select to anon, authenticated using (true);
drop policy if exists "Daily scores are public" on public.daily_scores;
create policy "Daily scores are public" on public.daily_scores for select to anon, authenticated using (true);
drop policy if exists "Players manage their own save" on public.player_saves;
create policy "Players manage their own save" on public.player_saves for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

create or replace function public.handle_new_codefire_user()
returns trigger language plpgsql security definer set search_path = '' as $$
declare requested_username text; safe_username text;
begin
  requested_username := coalesce(new.raw_user_meta_data ->> 'username', '');
  if requested_username !~ '^[A-Za-z0-9_]{3,18}$' then
    safe_username := 'player_' || substr(replace(new.id::text, '-', ''), 1, 8);
  else safe_username := requested_username; end if;
  insert into public.profiles (id, username) values (new.id, safe_username) on conflict (id) do nothing;
  return new;
end; $$;

drop trigger if exists on_codefire_user_created on auth.users;
create trigger on_codefire_user_created after insert on auth.users
for each row execute procedure public.handle_new_codefire_user();

-- This trigger-only SECURITY DEFINER function must not be callable through PostgREST RPC.
revoke all on function public.handle_new_codefire_user() from public, anon, authenticated;

-- Ranked practice progression accepts only the next uncleared level.
create or replace function public.record_practice_clear(p_level integer, p_score integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); current_best integer; inserted_count integer;
begin
  if uid is null then raise exception 'Sign in to submit a score.'; end if;
  if p_level is null or p_level < 1 or p_level > 999 then raise exception 'Invalid level.'; end if;
  if p_score is null or p_score < 0 or p_score > 200 then raise exception 'Invalid score.'; end if;
  select coalesce(max(level), 0) into current_best from public.practice_clears where user_id = uid;
  if p_level > current_best + 1 then raise exception 'Clear the previous level first to add this level to ranked progression.'; end if;
  insert into public.practice_clears(user_id, level, score) values(uid, p_level, p_score)
  on conflict (user_id, level) do nothing;
  get diagnostics inserted_count = row_count;
  return jsonb_build_object('recorded', inserted_count = 1, 'best_level', greatest(current_best, p_level));
end; $$;

create or replace function public.record_daily_score(p_score integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); saved_score integer;
begin
  if uid is null then raise exception 'Sign in to submit a score.'; end if;
  if p_score is null or p_score < 0 or p_score > 200 then raise exception 'Invalid score.'; end if;
  insert into public.daily_scores(user_id, challenge_date, score)
  values(uid, (timezone('utc', now()))::date, p_score)
  on conflict (user_id, challenge_date) do update
  set score = greatest(public.daily_scores.score, excluded.score), submitted_at = now();
  select score into saved_score from public.daily_scores
  where user_id = uid and challenge_date = (timezone('utc', now()))::date;
  return jsonb_build_object('score', saved_score);
end; $$;

revoke all on function public.record_practice_clear(integer, integer) from public, anon;
revoke all on function public.record_daily_score(integer) from public, anon;
grant execute on function public.record_practice_clear(integer, integer) to authenticated;
grant execute on function public.record_daily_score(integer) to authenticated;

create or replace view public.practice_leaderboard with (security_invoker = true) as
select p.id as user_id, p.username, coalesce(max(c.level), 0)::integer as level,
       coalesce(sum(c.score), 0)::bigint as total_score, count(c.id)::integer as levels_cleared
from public.profiles p left join public.practice_clears c on c.user_id = p.id
group by p.id, p.username;

create or replace view public.daily_leaderboard with (security_invoker = true) as
select d.challenge_date, p.id as user_id, p.username, d.score, d.submitted_at
from public.daily_scores d join public.profiles p on p.id = d.user_id;

grant select on public.practice_leaderboard, public.daily_leaderboard to anon, authenticated;
