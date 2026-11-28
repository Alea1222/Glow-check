-- Glow Check — Stage 2: private, user-added products (run after 0005_prices_checked.sql)
--
-- Catalogue products keep owner_id = null and source = 'catalogue', so every existing row
-- is unchanged. User-added products get owner_id = their user and source = 'user'.
-- Only the READ rule on the catalogue changes: it now hides other people's private products.
-- Nothing is deleted. Running this twice does nothing the second time.
-- Rollback: supabase/rollback/0008_user_products.down.sql

begin;

-- 1. New columns (existing rows get the defaults).
alter table public.products add column if not exists owner_id uuid references auth.users(id) on delete cascade;
alter table public.products add column if not exists source text not null default 'catalogue';

alter table public.products drop constraint if exists products_source_check;
alter table public.products add constraint products_source_check check (source in ('catalogue', 'user'));

-- A catalogue row has no owner; a user row always has one.
alter table public.products drop constraint if exists products_owner_matches_source;
alter table public.products add constraint products_owner_matches_source
  check ((source = 'user') = (owner_id is not null));

-- The same product can't be added twice by the same user. Built from brand and name only, in lower case,
-- letters and digits only, so "Glossier Cloud Paint" and "glossier cloud-paint" match.
alter table public.products add column if not exists dedupe_key text
  generated always as (
    lower(regexp_replace(brand, '[^a-zA-Z0-9]+', '', 'g')) || '|' || lower(regexp_replace(name, '[^a-zA-Z0-9]+', '', 'g'))
  ) stored;

create unique index if not exists products_user_dedupe
  on public.products (owner_id, dedupe_key)
  where owner_id is not null;

-- 2. READ rule for products: everyone sees the catalogue, each user sees only their own private products.
drop policy if exists "catalog read" on public.products;
create policy "catalog read" on public.products
  for select using (owner_id is null or owner_id = auth.uid());

-- Every change to a private product gets a fresh updated_at, so the app can detect edits made on another device.
-- Catalogue rows are not touched by this trigger.
create or replace function public.user_products_touch() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.source = 'user' then
    new.updated_at := now();
  end if;
  return new;
end $$;

drop trigger if exists user_products_touch on public.products;
create trigger user_products_touch before update on public.products
  for each row execute function public.user_products_touch();

-- 3. WRITE rules for products: users can manage only their own private products.
--    They can never create, change or delete a catalogue row, and can't hand a product to someone else.
drop policy if exists "own products insert" on public.products;
create policy "own products insert" on public.products
  for insert to authenticated
  with check (owner_id = auth.uid() and source = 'user');

drop policy if exists "own products update" on public.products;
create policy "own products update" on public.products
  for update to authenticated
  using (owner_id = auth.uid() and source = 'user')
  with check (owner_id = auth.uid() and source = 'user');

drop policy if exists "own products delete" on public.products;
create policy "own products delete" on public.products
  for delete to authenticated
  using (owner_id = auth.uid() and source = 'user');

-- 4. Child rows (prices, reviews, expert notes, videos) follow their product:
--    they're readable only when the product is. Catalogue rows behave exactly as before.
drop policy if exists "catalog read" on public.prices;
create policy "catalog read" on public.prices for select using (
  exists (select 1 from public.products p where p.id = prices.product_id and (p.owner_id is null or p.owner_id = auth.uid())));

drop policy if exists "catalog read" on public.reviews;
create policy "catalog read" on public.reviews for select using (
  exists (select 1 from public.products p where p.id = reviews.product_id and (p.owner_id is null or p.owner_id = auth.uid())));

drop policy if exists "catalog read" on public.expert_notes;
create policy "catalog read" on public.expert_notes for select using (
  exists (select 1 from public.products p where p.id = expert_notes.product_id and (p.owner_id is null or p.owner_id = auth.uid())));

drop policy if exists "catalog read" on public.videos;
create policy "catalog read" on public.videos for select using (
  exists (select 1 from public.products p where p.id = videos.product_id and (p.owner_id is null or p.owner_id = auth.uid())));

commit;
