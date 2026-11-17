-- Glow Check — full ingredient lists, for the routine and layering checks (run after 0002_real_products.sql)
-- ingredients: the full list in label order. null = not added yet.
-- base: only set to override what the app works out from the list.

alter table public.products add column if not exists ingredients text[];
alter table public.products add column if not exists ingredients_url text;
alter table public.products add column if not exists base text check (base in ('water', 'silicone', 'oil'));
