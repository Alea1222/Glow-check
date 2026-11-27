-- ============================================================================
-- Glow Check: add the six skincare products to glow base (development).
-- Serum, toner, exfoliant, lip balm, eye cream, face mask. Generated from data/seed.json.
-- These products have NO photos yet, so they keep the monogram fallback.
-- NOT APPLIED. Review, then run in the SQL Editor.
--
-- What it changes (only these, only for products that don't exist yet):
--   * public.products: up to six new catalogue rows.
--   * public.prices, public.reviews, public.videos: rows for those NEW products only.
-- It never updates or deletes an existing row, and doesn't touch shelves, saved
-- products, profiles, user-added products, or any other product.
-- Safe to run twice: the second run inserts nothing.
--
-- Runs in one transaction. Part 1 is read only. Part 2 applies the change.
-- ============================================================================

-- PART 1 (read only): which of the six already exist? Rows marked true are skipped.
select w.id, exists (select 1 from public.products p where p.id = w.id) as already_exists
from (values ('the-ordinary-niacinamide-10-zinc-1'), ('the-ordinary-glycolic-acid-7-toner'), ('paulas-choice-skin-perfecting-2-bha-liquid-exfoliant'), ('laneige-lip-sleeping-mask'), ('medicube-pdrn-pink-peptide-eye-serum'), ('biodance-bio-collagen-real-deep-mask')) as w(id);

begin;

-- The ids that are new in this run. Child rows are only added for these.
create temporary table fresh_products on commit drop as
select w.id from (values ('the-ordinary-niacinamide-10-zinc-1'), ('the-ordinary-glycolic-acid-7-toner'), ('paulas-choice-skin-perfecting-2-bha-liquid-exfoliant'), ('laneige-lip-sleeping-mask'), ('medicube-pdrn-pink-peptide-eye-serum'), ('biodance-bio-collagen-real-deep-mask')) as w(id)
where not exists (select 1 from public.products p where p.id = w.id);

insert into public.products (
  id, brand, name, size, category, texture, fragrance, essential_oils, skin_types, actives,
  key_ingredients, shade_max, white_cast, image_url, tint, love, complaint, expert_rating,
  expert_take, rating_clean, rating_all, review_count, site_count, rating_source, rating_url,
  how_to, is_sample, ingredients, ingredients_url, base, awards, prices_checked
)
select v.* from (values
  ('the-ordinary-niacinamide-10-zinc-1', 'The Ordinary', 'Niacinamide 10% + Zinc 1% Oil Control Serum', '1 fl oz (30 ml)', 'Serum', 'Light serum', false, false, array['Oily', 'Combination']::text[], array['niacinamide', 'zinc PCA']::text[], '[{"name":"Niacinamide","does":"Helps balance oil and even tone"},{"name":"Zinc PCA","does":"Helps control oil"}]'::jsonb, null::int, false, null::text, '#F4F4F2', '', '', null::numeric, '', null::numeric, null::numeric, null::int, 0, null::text, null::text, '{}'::text[], false, array['Aqua', 'Niacinamide', 'Pentylene Glycol', 'Zinc PCA', 'Dimethyl Isosorbide', 'Tamarindus Indica Seed Gum', 'Xanthan Gum', 'Isoceteth-20', 'Ethoxydiglycol', 'Phenoxyethanol', 'Chlorphenesin']::text[], 'https://theordinary.com/en-us/niacinamide-10-zinc-1-serum-100436.html', null::text, '[]'::jsonb, null::date),
  ('the-ordinary-glycolic-acid-7-toner', 'The Ordinary', 'Glycolic Acid 7% Exfoliating Toner', '8.1 fl oz (240 ml)', 'Toner', 'Water-based toner', false, false, '{}'::text[], array['glycolic acid']::text[], '[{"name":"Glycolic acid 7%","does":"Exfoliates and brightens"}]'::jsonb, null::int, false, null::text, '#F4F4F2', '', '', null::numeric, '', null::numeric, null::numeric, null::int, 0, null::text, null::text, '{}'::text[], false, null::text[], null::text, null::text, '[]'::jsonb, null::date),
  ('paulas-choice-skin-perfecting-2-bha-liquid-exfoliant', 'Paula''s Choice', 'SKIN PERFECTING 2% BHA Liquid Exfoliant', '4 fl oz (118 ml)', 'Exfoliant', 'Liquid', false, false, '{}'::text[], array['salicylic acid']::text[], '[{"name":"Salicylic acid (BHA)","does":"Exfoliates inside pores"}]'::jsonb, null::int, false, null::text, '#F4F4F2', '', '', null::numeric, '', null::numeric, null::numeric, null::int, 0, null::text, null::text, '{}'::text[], false, array['Water', 'Methylpropanediol', 'Butylene Glycol', 'Salicylic Acid', 'Polysorbate 20', 'Green Tea Leaf Extract', 'Sodium Hydroxide', 'Tetrasodium EDTA']::text[], 'https://www.sephora.com/product/paula-s-choice-skin-perfecting-2-bha-liquid-exfoliant-P469502', null::text, '[]'::jsonb, null::date),
  ('laneige-lip-sleeping-mask', 'LANEIGE', 'Lip Sleeping Mask', '0.7 oz (20 g)', 'Lip balm', 'Overnight sleeping mask', true, false, '{}'::text[], array['shea butter', 'murumuru seed butter', 'coconut oil', 'ascorbic acid']::text[], '[{"name":"Berry Mix Complex","does":"Antioxidants"},{"name":"Shea and murumuru butters, coconut oil","does":"Moisture overnight"},{"name":"Vitamin C","does":"Protects from outside stressors"}]'::jsonb, null::int, false, null::text, '#F4F4F2', '', '', null::numeric, '', null::numeric, null::numeric, null::int, 0, null::text, null::text, '{}'::text[], false, null::text[], null::text, null::text, '[]'::jsonb, '2026-11-23'::date),
  ('medicube-pdrn-pink-peptide-eye-serum', 'medicube', 'PDRN Pink Peptide Eye Serum', '1.01 fl oz (30 ml)', 'Eye cream', 'Serum', false, false, '{}'::text[], array['PDRN', 'retinol', 'niacinamide']::text[], '[{"name":"Salmon DNA (PDRN)","does":"Skin repair support"},{"name":"Retinol","does":"Fine lines"},{"name":"Niacinamide","does":"Uneven tone"}]'::jsonb, null::int, false, null::text, '#F4F4F2', '', '', null::numeric, '', null::numeric, null::numeric, null::int, 0, null::text, null::text, '{}'::text[], false, null::text[], null::text, null::text, '[]'::jsonb, null::date),
  ('biodance-bio-collagen-real-deep-mask', 'BIODANCE', 'Bio-Collagen Real Deep Mask', '34 g per mask (box of 4)', 'Face mask', 'Hydrogel mask', false, false, '{}'::text[], array['collagen', 'hyaluronic acid', 'galactomyces ferment filtrate', 'niacinamide']::text[], '[{"name":"Ultra-low molecular collagen (243 Da)","does":"Hydration"},{"name":"Oligo hyaluronic acid","does":"Holds moisture"},{"name":"Galactomyces ferment filtrate","does":"Skin-smoothing ferment"}]'::jsonb, null::int, false, null::text, '#F4F4F2', '', '', null::numeric, '', null::numeric, null::numeric, null::int, 0, null::text, null::text, '{}'::text[], false, null::text[], null::text, null::text, '[]'::jsonb, null::date)
) as v(id, brand, name, size, category, texture, fragrance, essential_oils, skin_types, actives,
  key_ingredients, shade_max, white_cast, image_url, tint, love, complaint, expert_rating,
  expert_take, rating_clean, rating_all, review_count, site_count, rating_source, rating_url,
  how_to, is_sample, ingredients, ingredients_url, base, awards, prices_checked)
where v.id in (select id from fresh_products)
on conflict (id) do nothing;

insert into public.prices (product_id, store, price, url)
select v.product_id, v.store, v.price, v.url from (values
  ('laneige-lip-sleeping-mask', 'LANEIGE US', 24.00, 'https://us.laneige.com/collections/lip-products/products/lip-sleeping-mask?variant=31851430641716')
) as v(product_id, store, price, url)
where v.product_id in (select id from fresh_products);

-- No reviews or videos for these six in the seed file, so none are added.

-- PART 2 (read only, before commit): the new rows, and the total. Expect the total to go up by six.
select id, brand, name, category from public.products where id in (select id from fresh_products) order by category;
select count(*) as products_total from public.products;

commit;
