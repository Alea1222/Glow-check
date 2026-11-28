-- Glow Check — YouTube chapters and a start point (run after 0006_video_details.sql)
-- Safe on a live database: it only adds two empty columns to the videos table. Nothing is deleted
-- or changed, and running it twice does nothing the second time.

begin;

alter table public.videos add column if not exists chapters jsonb;   -- [{"t": 135, "label": "Texture"}], from the description
alter table public.videos add column if not exists start_sec int;    -- start here: where this product comes up

commit;
