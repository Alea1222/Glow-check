-- Glow Check — fields for real product data (run after 0001_init.sql)

alter table public.products alter column expert_rating drop not null;
alter table public.products alter column expert_rating drop default;
alter table public.products add column if not exists size text;
alter table public.products add column if not exists essential_oils boolean not null default false;
alter table public.products add column if not exists actives text[] not null default '{}';
alter table public.products add column if not exists rating_source text;
alter table public.products add column if not exists rating_url text;

alter table public.videos add column if not exists video_id text;
alter table public.videos add column if not exists type text not null default 'review' check (type in ('review', 'howto'));
alter table public.videos alter column sponsored drop not null;
