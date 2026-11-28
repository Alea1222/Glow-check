-- Glow Check — checked awards for each product, e.g. Allure Best of Beauty (run after 0003_ingredients.sql)
-- Each award: {"name": "...", "year": 2025, "url": "link to the announcement"}

alter table public.products add column if not exists awards jsonb not null default '[]';
