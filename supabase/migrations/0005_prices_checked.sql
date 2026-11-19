-- Glow Check — the date each product's prices were last checked (run after 0004_awards.sql)
-- Shown on the product page as "Prices checked <date>". Null = not recorded.

alter table public.products add column if not exists prices_checked date;
