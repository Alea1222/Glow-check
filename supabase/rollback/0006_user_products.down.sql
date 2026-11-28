-- Rollback for supabase/migrations/0006_user_products.sql
-- WARNING: deletes every private (user-added) product, and the saved rows that point at them.
-- Export the products table first if you may want them back.
begin;

-- Put back the original rule: everyone can read every product row.
drop policy if exists "catalog read" on public.products;
create policy "catalog read" on public.products for select using (true);
drop policy if exists "own products insert" on public.products;
drop policy if exists "own products update" on public.products;
drop policy if exists "own products delete" on public.products;

-- Put back the original child-table rules.
drop policy if exists "catalog read" on public.prices;
create policy "catalog read" on public.prices for select using (true);
drop policy if exists "catalog read" on public.reviews;
create policy "catalog read" on public.reviews for select using (true);
drop policy if exists "catalog read" on public.expert_notes;
create policy "catalog read" on public.expert_notes for select using (true);
drop policy if exists "catalog read" on public.videos;
create policy "catalog read" on public.videos for select using (true);

drop trigger if exists user_products_touch on public.products;
drop function if exists public.user_products_touch();

-- Private products must go before their owner column does, or they would become public catalogue rows.
delete from public.products where source = 'user';

drop index if exists public.products_user_dedupe;
alter table public.products drop constraint if exists products_owner_matches_source;
alter table public.products drop constraint if exists products_source_check;
alter table public.products drop column if exists dedupe_key;
alter table public.products drop column if exists source;
alter table public.products drop column if exists owner_id;

commit;
