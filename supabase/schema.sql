-- MD Editor cross-device preset, edit-state & instant Sync Code schema for Supabase
-- Run this in your Supabase SQL Editor to enable multi-device cloud sync.

create table if not exists public.user_presets (
  id text not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  description text not null default '',
  adjustments jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

alter table public.user_presets enable row level security;

create policy "Users can manage their own presets"
  on public.user_presets
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create table if not exists public.user_editor_state (
  user_id uuid primary key references auth.users(id) on delete cascade,
  active_preset_id text null,
  adjustments jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.user_editor_state enable row level security;

create policy "Users can manage their own editor state"
  on public.user_editor_state
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- Instant cross-device Sync Code snapshots (no email check required)
create table if not exists public.sync_snapshots (
  code text primary key,
  payload jsonb not null,
  created_at timestamptz not null default now()
);

alter table public.sync_snapshots enable row level security;

create policy "Anyone with code can read snapshot"
  on public.sync_snapshots
  for select
  using (true);

create policy "Anyone can create snapshot"
  on public.sync_snapshots
  for insert
  with check (true);
