-- MD Editor zero-login cross-device handoff (Photos + Recipes + Progress)
-- Safe to re-run anytime in your Supabase SQL Editor.

-- 1. Snapshots table for short Sync Codes (MD-XXXX-XX)
create table if not exists public.sync_snapshots (
  code text primary key,
  payload jsonb not null,
  created_at timestamptz not null default now()
);

grant select, insert, update, delete on public.sync_snapshots to anon, authenticated;

alter table public.sync_snapshots enable row level security;

drop policy if exists "Anyone with code can read snapshot" on public.sync_snapshots;
create policy "Anyone with code can read snapshot"
  on public.sync_snapshots
  for select
  using (true);

drop policy if exists "Anyone can create snapshot" on public.sync_snapshots;
create policy "Anyone can create snapshot"
  on public.sync_snapshots
  for insert
  with check (true);

-- 2. Storage bucket for zero-login photo handoff across devices
insert into storage.buckets (id, name, public)
values ('sync-photos', 'sync-photos', true)
on conflict (id) do update set public = true;

drop policy if exists "Public read sync-photos" on storage.objects;
create policy "Public read sync-photos"
  on storage.objects
  for select
  using (bucket_id = 'sync-photos');

drop policy if exists "Anyone upload sync-photos" on storage.objects;
create policy "Anyone upload sync-photos"
  on storage.objects
  for insert
  with check (bucket_id = 'sync-photos');
