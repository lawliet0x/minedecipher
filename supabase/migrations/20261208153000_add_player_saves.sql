create table if not exists public.player_saves (
  user_id uuid primary key references auth.users(id) on delete cascade,
  save_json jsonb not null check (jsonb_typeof(save_json) = 'object'),
  updated_at timestamptz not null default now()
);

alter table public.player_saves enable row level security;
revoke all on public.player_saves from anon, authenticated;
grant select, insert, update on public.player_saves to authenticated;

drop policy if exists "Players manage their own save" on public.player_saves;
create policy "Players manage their own save" on public.player_saves for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
