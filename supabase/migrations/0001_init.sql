-- Glow Check — initial database
-- Run this once in Supabase: Dashboard → SQL Editor → New query → paste → Run.

-- ============ Catalog (public, read-only for users) ============

create table if not exists public.products (
  id              text primary key,
  brand           text not null,
  name            text not null,
  category        text not null,           -- subcategory, e.g. 'Moisturizer'
  texture         text not null default '',
  fragrance       boolean not null default false,
  skin_types      text[] not null default '{}',
  key_ingredients jsonb not null default '[]',  -- [{ "name": "...", "does": "..." }]
  shade_max       int,                      -- deepest shade index (makeup only)
  white_cast      boolean not null default false,
  image_url       text,
  tint            text not null default '#F4F0F5',
  love            text not null default '',
  complaint       text not null default '',
  expert_rating   numeric(3,1) not null default 0,   -- 0–10
  expert_take     text not null default '',
  rating_clean    numeric(2,1) not null default 0,   -- 0–5, sponsored removed
  rating_all      numeric(2,1) not null default 0,   -- 0–5, everything
  review_count    int not null default 0,
  site_count      int not null default 0,
  how_to          text[] not null default '{}',
  is_sample       boolean not null default false,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index if not exists products_category_idx on public.products (category);

create table if not exists public.prices (
  id          bigint generated always as identity primary key,
  product_id  text not null references public.products(id) on delete cascade,
  store       text not null,
  price       numeric(8,2) not null,
  url         text not null default '',
  checked_at  timestamptz not null default now(),
  unique (product_id, store)
);

create table if not exists public.reviews (
  id          bigint generated always as identity primary key,
  product_id  text not null references public.products(id) on delete cascade,
  source      text not null,                -- 'Sephora', 'Reddit', 'TikTok', ...
  rating      int not null check (rating between 1 and 5),
  body        text not null,
  skin_type   text,
  flag        text check (flag in ('verified', 'sponsored', 'free')),
  url         text,
  created_at  timestamptz not null default now()
);
create index if not exists reviews_product_idx on public.reviews (product_id);

create table if not exists public.expert_notes (
  id          bigint generated always as identity primary key,
  product_id  text not null references public.products(id) on delete cascade,
  who         text not null,
  source      text not null,
  take        text not null,
  verdict     text not null default 'recommends' check (verdict in ('recommends', 'mixed', 'pending')),
  url         text
);

create table if not exists public.videos (
  id          bigint generated always as identity primary key,
  product_id  text not null references public.products(id) on delete cascade,
  platform    text not null check (platform in ('TikTok', 'YouTube', 'Instagram')),
  title       text not null,
  creator     text not null,
  url         text not null default '',
  sponsored   boolean not null default false
);

-- ============ User data (private to each user) ============

create table if not exists public.profiles (
  id              uuid primary key references auth.users(id) on delete cascade,
  display_name    text not null default '',
  skin            text not null default 'Combination',
  midday          text not null default 'Comfy',
  shade           int  not null default 4,
  undertone       text not null default 'Neutral',
  scents          text[] not null default '{}',
  avoid           text[] not null default '{}',
  budget          text not null default '$15–30',
  hide_sponsored  boolean not null default true,
  onboarded       boolean not null default false,
  updated_at      timestamptz not null default now()
);

create table if not exists public.saved_products (
  user_id     uuid not null references auth.users(id) on delete cascade,
  product_id  text not null references public.products(id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (user_id, product_id)
);

-- ============ Row Level Security ============
-- Catalog: anyone can read, nobody can write from the app (only the service key / dashboard).
alter table public.products      enable row level security;
alter table public.prices        enable row level security;
alter table public.reviews       enable row level security;
alter table public.expert_notes  enable row level security;
alter table public.videos        enable row level security;

drop policy if exists "catalog read" on public.products;
create policy "catalog read" on public.products     for select using (true);
drop policy if exists "catalog read" on public.prices;
create policy "catalog read" on public.prices       for select using (true);
drop policy if exists "catalog read" on public.reviews;
create policy "catalog read" on public.reviews      for select using (true);
drop policy if exists "catalog read" on public.expert_notes;
create policy "catalog read" on public.expert_notes for select using (true);
drop policy if exists "catalog read" on public.videos;
create policy "catalog read" on public.videos       for select using (true);

-- Profiles and saved items: each user can only see and change their own rows.
alter table public.profiles       enable row level security;
alter table public.saved_products enable row level security;

drop policy if exists "own profile" on public.profiles;
create policy "own profile" on public.profiles
  for all using (auth.uid() = id) with check (auth.uid() = id);

drop policy if exists "own saved" on public.saved_products;
create policy "own saved" on public.saved_products
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
