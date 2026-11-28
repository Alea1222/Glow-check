-- ============================================================================
-- Glow Check: set image_url for six existing products in glow base (development).
-- NOT APPLIED. Run STEP 1 and STEP 2 first, then the UPDATE, then STEP 3.
--
-- What it changes: only the image_url column, only on these six product ids,
-- and only where image_url is currently empty (so it can't overwrite anything).
-- It does not touch prices, reviews, expert notes, videos, shelves, saved
-- products, profiles or any other product.
--
-- The image files live in public/products/ in the project and are served by the
-- app at /products/<id>.webp, so the same relative path works in demo mode and in
-- the Supabase-connected app.
--
-- Licence: these photos were taken from each brand's own product page. They are
-- for the private classroom demo only, not for public release.
-- ============================================================================

-- STEP 1 (read only): current state. Expect image_url to be null for all six.
select id, brand, name, image_url
from public.products
where id in (
  'neutrogena-hydro-boost-water-gel',
  'cerave-pm-facial-moisturizing-lotion',
  'the-ordinary-nmf-ha',
  'cerave-hydrating-mineral-sunscreen-spf-30-sheer-tint',
  'cerave-hydrating-facial-cleanser',
  'cerave-foaming-facial-cleanser'
)
order by id;

begin;

-- STEP 2: the update. Six rows at most; rows that already have an image are skipped.
update public.products as p
set image_url = v.image_url
from (values
  ('neutrogena-hydro-boost-water-gel', '/products/neutrogena-hydro-boost-water-gel.webp'),
  ('cerave-pm-facial-moisturizing-lotion', '/products/cerave-pm-facial-moisturizing-lotion.webp'),
  ('the-ordinary-nmf-ha', '/products/the-ordinary-nmf-ha.webp'),
  ('cerave-hydrating-mineral-sunscreen-spf-30-sheer-tint', '/products/cerave-hydrating-mineral-sunscreen-spf-30-sheer-tint.webp'),
  ('cerave-hydrating-facial-cleanser', '/products/cerave-hydrating-facial-cleanser.webp'),
  ('cerave-foaming-facial-cleanser', '/products/cerave-foaming-facial-cleanser.webp')
) as v(id, image_url)
where p.id = v.id
  and p.image_url is null;

-- STEP 3 (read only): check the result before committing. Expect six rows with an image.
select id, image_url
from public.products
where image_url is not null
order by id;

commit;
