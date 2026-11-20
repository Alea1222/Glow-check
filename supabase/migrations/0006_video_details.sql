-- Glow Check — video details from `npm run videos` (run after 0005_prices_checked.sql)
-- Safe on a live database: it only adds empty columns to the videos table. Nothing is deleted or changed,
-- and running it twice does nothing the second time.

begin;

alter table public.videos add column if not exists sponsor_reason text;        -- the evidence behind "sponsored"
alter table public.videos add column if not exists affiliate boolean;          -- creator earns from links
alter table public.videos add column if not exists tags text[] not null default '{}'; -- expert, critical, comparison, long-term, brand
alter table public.videos add column if not exists thumbnail_url text;
alter table public.videos add column if not exists channel_url text;
alter table public.videos add column if not exists published_at date;
alter table public.videos add column if not exists duration_sec int;
alter table public.videos add column if not exists views bigint;               -- null = unknown (never 0 for unknown)
alter table public.videos add column if not exists likes bigint;
alter table public.videos add column if not exists comments bigint;
alter table public.videos add column if not exists stats_checked_at date;      -- YouTube numbers must be refreshed within 30 days
alter table public.videos add column if not exists source text;                -- youtube-api, web-search, manual

commit;
