-- Run this in Supabase SQL Editor. This is a simple prototype policy.
create table if not exists public.love_rooms (
  code text primary key,
  state jsonb not null,
  created_at timestamptz not null default now()
);
alter table public.love_rooms enable row level security;
drop policy if exists "rooms can be read by game clients" on public.love_rooms;
drop policy if exists "rooms can be created by game clients" on public.love_rooms;
drop policy if exists "rooms can be updated by game clients" on public.love_rooms;
create policy "rooms can be read by game clients" on public.love_rooms for select to anon using (true);
create policy "rooms can be created by game clients" on public.love_rooms for insert to anon with check (true);
create policy "rooms can be updated by game clients" on public.love_rooms for update to anon using (true) with check (true);
alter publication supabase_realtime add table public.love_rooms;
