-- Rollback for supabase/migrations/0007_shelf_sync.sql
-- WARNING: removes the Shelf details (status, routine, amount left, price watch) from every saved product.
-- Export saved_products first (Supabase dashboard → Table Editor → Export) if you may want them back.
begin;

drop function if exists public.add_user_product(jsonb, text, text[], smallint);
drop trigger if exists saved_products_touch on public.saved_products;
drop function if exists public.saved_products_touch();

alter table public.saved_products drop column if exists updated_at;
alter table public.saved_products drop column if exists version;
alter table public.saved_products drop column if exists watch_from;
alter table public.saved_products drop column if exists left_pct;
alter table public.saved_products drop column if exists routine;
alter table public.saved_products drop column if exists status;

commit;
