-- ============================================================================
-- YouTube Cinema 2.0 — Supabase Cloud Sync Database Schema
-- Run this SQL once in your Supabase Dashboard -> SQL Editor.
-- All tables enforce strict Row Level Security (RLS) so each user can only
-- read and write their own YouTube Cinema library data.
-- ============================================================================

-- 1. Watch History & Resume Timestamps
create table if not exists public.ytc_history (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  video_id text not null,
  title text not null default '',
  channel_id text default '',
  channel_title text default '',
  channel_avatar text default '',
  thumbnail text default '',
  category_id text default '',
  playlist_id text default null,
  last_position integer not null default 0,
  duration integer not null default 0,
  watched_at timestamptz not null default now(),
  unique (user_id, video_id)
);

-- 2. Smart Watch Later Queue
create table if not exists public.ytc_watch_later (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  video_id text not null,
  title text not null default '',
  channel_id text default '',
  channel_title text default '',
  channel_avatar text default '',
  thumbnail text default '',
  duration text default '',
  watched boolean not null default false,
  added_at timestamptz not null default now(),
  unique (user_id, video_id)
);

-- 3. Favorites / Bookmarks
create table if not exists public.ytc_favorites (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  video_id text not null,
  title text not null default '',
  channel_id text default '',
  channel_title text default '',
  channel_avatar text default '',
  thumbnail text default '',
  saved_at timestamptz not null default now(),
  unique (user_id, video_id)
);

-- 4. Custom Playlists
create table if not exists public.ytc_playlists (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  videos jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 5. Application-Level Followed Channels (Subscriptions)
create table if not exists public.ytc_subscriptions (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  channel_id text not null,
  channel_title text not null default '',
  channel_avatar text default '',
  followed_at timestamptz not null default now(),
  unique (user_id, channel_id)
);

-- 6. User Preferences, Notes, Feed Filters & Real Viewing Analytics
create table if not exists public.ytc_user_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  preferences jsonb not null default '{}'::jsonb,
  notes jsonb not null default '{}'::jsonb,
  hidden_channels jsonb not null default '[]'::jsonb,
  not_interested jsonb not null default '[]'::jsonb,
  analytics_sessions jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);

-- Indexes for fast per-user queries
create index if not exists idx_ytc_history_user_watched on public.ytc_history (user_id, watched_at desc);
create index if not exists idx_ytc_watch_later_user_added on public.ytc_watch_later (user_id, added_at desc);
create index if not exists idx_ytc_favorites_user_saved on public.ytc_favorites (user_id, saved_at desc);
create index if not exists idx_ytc_playlists_user on public.ytc_playlists (user_id, updated_at desc);
create index if not exists idx_ytc_subscriptions_user on public.ytc_subscriptions (user_id, followed_at desc);

-- Enable Row Level Security (RLS) on every table
alter table public.ytc_history enable row level security;
alter table public.ytc_watch_later enable row level security;
alter table public.ytc_favorites enable row level security;
alter table public.ytc_playlists enable row level security;
alter table public.ytc_subscriptions enable row level security;
alter table public.ytc_user_settings enable row level security;

-- Strict User-Owned RLS Policies
drop policy if exists "Users manage own history" on public.ytc_history;
create policy "Users manage own history" on public.ytc_history
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "Users manage own watch later" on public.ytc_watch_later;
create policy "Users manage own watch later" on public.ytc_watch_later
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "Users manage own favorites" on public.ytc_favorites;
create policy "Users manage own favorites" on public.ytc_favorites
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "Users manage own playlists" on public.ytc_playlists;
create policy "Users manage own playlists" on public.ytc_playlists
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "Users manage own subscriptions" on public.ytc_subscriptions;
create policy "Users manage own subscriptions" on public.ytc_subscriptions
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "Users manage own settings" on public.ytc_user_settings;
create policy "Users manage own settings" on public.ytc_user_settings
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
