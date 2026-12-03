-- Glow Check: migrations 0008 + 0009 together. Paste all of this into Supabase > SQL Editor > New query, then Run.
-- Safe to run twice. Deletes nothing.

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

-- Glow Check — Stage 2: Shelf details and the add-product function (run after 0008_user_products.sql)
--
-- saved_products already says "this user saved this product". These columns add the Shelf details.
-- Existing saved rows get the same defaults the app already assumes (later, no routine), so nothing changes for them.
-- Rollback: supabase/rollback/0009_shelf_sync.down.sql

begin;

alter table public.saved_products add column if not exists status text not null default 'later';
alter table public.saved_products drop constraint if exists saved_products_status_check;
alter table public.saved_products add constraint saved_products_status_check check (status in ('owned', 'using', 'later'));

alter table public.saved_products add column if not exists routine text[] not null default '{}';
alter table public.saved_products drop constraint if exists saved_products_routine_check;
alter table public.saved_products add constraint saved_products_routine_check check (routine <@ array['morning', 'evening']::text[]);

alter table public.saved_products add column if not exists left_pct smallint;
alter table public.saved_products drop constraint if exists saved_products_left_check;
alter table public.saved_products add constraint saved_products_left_check check (left_pct is null or left_pct between 0 and 100);

alter table public.saved_products add column if not exists watch_from numeric(10, 2);
alter table public.saved_products drop constraint if exists saved_products_watch_check;
alter table public.saved_products add constraint saved_products_watch_check check (watch_from is null or watch_from > 0);

-- Version number used to detect changes made on another device. Every change adds one.
alter table public.saved_products add column if not exists version integer not null default 1;
alter table public.saved_products add column if not exists updated_at timestamptz not null default now();

-- Keeps version and updated_at honest, whatever the app sends.
create or replace function public.saved_products_touch() returns trigger
language plpgsql set search_path = public as $$
begin
  if tg_op = 'UPDATE' then
    new.version := old.version + 1;
  end if;
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists saved_products_touch on public.saved_products;
create trigger saved_products_touch before insert or update on public.saved_products
  for each row execute function public.saved_products_touch();

-- Add a private product and put it on the shelf, in one step.
-- security invoker: the normal row rules apply, so the function can't do more than the caller could.
-- Returns the product id to use (the existing one if the same product was already added).
create or replace function public.add_user_product(
  p jsonb,
  shelf_status text,
  shelf_routine text[],
  shelf_left smallint default null
) returns text
language plpgsql security invoker set search_path = public as $$
declare
  uid uuid := auth.uid();
  new_id text := p->>'id';
  brand text := btrim(coalesce(p->>'brand', ''));
  name text := btrim(coalesce(p->>'name', ''));
  category text := btrim(coalesce(p->>'category', ''));
  size text := nullif(btrim(coalesce(p->>'size', '')), '');
  ingredients text[];
  existing text;
  key text;
begin
  if uid is null then
    raise exception 'Sign in to add a product' using errcode = '42501';
  end if;
  if new_id is null or new_id !~ '^custom:[0-9a-fA-F-]{8,64}$' then
    raise exception 'Invalid product id';
  end if;
  if brand = '' or length(brand) > 80 or name = '' or length(name) > 120 or length(category) > 60 then
    raise exception 'Brand, name or category is missing or too long';
  end if;
  if size is not null and length(size) > 40 then
    raise exception 'Size is too long';
  end if;
  if shelf_status not in ('owned', 'using', 'later') then
    raise exception 'Invalid shelf status';
  end if;
  if shelf_routine is not null and not (shelf_routine <@ array['morning', 'evening']::text[]) then
    raise exception 'Invalid routine';
  end if;
  if shelf_left is not null and (shelf_left < 0 or shelf_left > 100) then
    raise exception 'Invalid amount left';
  end if;

  if p ? 'ingredients' and jsonb_typeof(p->'ingredients') = 'array' then
    if jsonb_array_length(p->'ingredients') > 300 then
      raise exception 'Too many ingredients';
    end if;
    select array_agg(x) into ingredients
    from (select btrim(value) as x from jsonb_array_elements_text(p->'ingredients') where btrim(value) <> '') s;
    if exists (select 1 from unnest(ingredients) i where length(i) > 200) then
      raise exception 'An ingredient name is too long';
    end if;
  end if;

  -- Same brand and name as one of the user's own products: return that one instead of adding a copy.
  key := lower(regexp_replace(brand, '[^a-zA-Z0-9]+', '', 'g')) || '|' || lower(regexp_replace(name, '[^a-zA-Z0-9]+', '', 'g'));
  select id into existing from public.products where owner_id = uid and dedupe_key = key;
  if existing is not null then
    new_id := existing;
  else
    insert into public.products (
      id, owner_id, source, brand, name, category, size, ingredients,
      rating_clean, rating_all, review_count, expert_rating
    ) values (
      new_id, uid, 'user', brand, name, category, size, ingredients,
      null,  -- no rating: never invent one
      0, 0,  -- NOT NULL columns; the app ignores these for user-added products
      null
    );
  end if;

  insert into public.saved_products (user_id, product_id, status, routine, left_pct)
  values (uid, new_id, shelf_status, coalesce(shelf_routine, '{}'), shelf_left)
  on conflict (user_id, product_id) do update
    set status = excluded.status, routine = excluded.routine, left_pct = excluded.left_pct;

  return new_id;
end $$;

revoke all on function public.add_user_product(jsonb, text, text[], smallint) from public, anon;
grant execute on function public.add_user_product(jsonb, text, text[], smallint) to authenticated;

commit;
