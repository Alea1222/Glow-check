-- Glow Check — price-check dates and "no rating yet" (run after 0004_awards.sql)
-- Safe on a live database: it only adds one empty column and allows null in three rating columns.
-- No table, row or value is deleted or changed, and running it twice does nothing the second time.

begin;

-- The date each product's prices were last checked, shown as "Prices checked <date>". Null = not recorded.
alter table public.products add column if not exists prices_checked date;

-- Null = no rating that belongs to this product (e.g. the store pools several products' reviews).
-- The app then shows "rating pending" instead of a borrowed number. Existing values stay as they are.
alter table public.products alter column rating_clean drop not null;
alter table public.products alter column rating_all drop not null;
alter table public.products alter column review_count drop not null;

commit;
