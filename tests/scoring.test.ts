import { test } from 'node:test';
import assert from 'node:assert/strict';
import seed from '../data/seed.json' with { type: 'json' };
import { DEFAULT_PROFILE } from '../lib/constants';
import { dupesFor, glowScore, lowestPrice, matchFor } from '../lib/scoring';
import type { Product } from '../lib/types';

const all = (seed as unknown as { products: Product[] }).products;
const byId = (id: string) => all.find((p) => p.id === id)!;
const cat = (p: Product) => all.filter((x) => x.category === p.category);

test('every product with a rating has a score between 0 and 100', () => {
  for (const p of all.filter((x) => x.ratingClean !== null)) {
    const { score } = glowScore(p, cat(p));
    assert.ok(score !== null && score >= 0 && score <= 100, `${p.id} score ${score}`);
  }
});

test('no product-specific rating → no score and no user part, never one made from price alone', () => {
  const p = { ...byId('cerave-pm-facial-moisturizing-lotion'), ratingClean: null, ratingAll: null, reviewCount: null };
  const s = glowScore(p, cat(p));
  assert.equal(s.score, null);
  assert.equal(s.userPct, null);
});

test('a product without a score is never offered as a cheaper pick, and gets none itself', () => {
  const pricey = byId('tatcha-the-water-cream');
  const noRating = { ...byId('the-ordinary-nmf-ha'), ratingClean: null, ratingAll: null, reviewCount: null };
  const pool = cat(pricey).map((x) => (x.id === noRating.id ? noRating : x));
  assert.ok(!dupesFor(pricey, pool, 10).some((d) => d.product.id === noRating.id));
  assert.deepEqual(dupesFor(noRating, pool), []);
});

test('the two CeraVe cleansers have no rating (Ulta pools their reviews), so they show as pending', () => {
  for (const id of ['cerave-hydrating-facial-cleanser', 'cerave-foaming-facial-cleanser']) {
    const p = byId(id);
    assert.equal(p.ratingClean, null, id);
    assert.equal(p.reviewCount, null, id);
    assert.equal(p.reviews.length, 0, id);
  }
});

test('no expert rating → score uses users and price only (2:1), never an invented expert number', () => {
  const p = byId('cerave-pm-facial-moisturizing-lotion');
  const s = glowScore(p, cat(p));
  assert.equal(s.expertPending, true);
  assert.equal(s.expertPct, null);
  assert.equal(s.score, Math.round((s.userPct! * 0.4 + s.pricePct * 0.2) / 0.6));
});

test('with an expert rating → published 40/40/20 formula', () => {
  const p = { ...byId('cerave-pm-facial-moisturizing-lotion'), expertRating: 9 };
  const s = glowScore(p, cat(p));
  assert.equal(s.score, Math.round(90 * 0.4 + s.userPct! * 0.4 + s.pricePct * 0.2));
});

test('cheapest product in a category gets the full price score', () => {
  const moist = all.filter((p) => p.category === 'Moisturizer');
  const cheapest = [...moist].sort((a, b) => lowestPrice(a).price - lowestPrice(b).price)[0];
  assert.equal(glowScore(cheapest, moist).pricePct, 100);
});

test('avoiding fragrance lowers the match for a fragranced product', () => {
  const p = byId('neutrogena-hydro-boost-water-gel');
  assert.ok(matchFor(p, { ...DEFAULT_PROFILE, avoid: ['Fragrance'] }).match < matchFor(p, DEFAULT_PROFILE).match);
});

test('avoiding essential oils warns on First Aid Beauty', () => {
  const m = matchFor(byId('first-aid-beauty-ultra-repair-cream'), { ...DEFAULT_PROFILE, avoid: ['Essential oils'] });
  assert.ok(m.reasons.some((r) => !r.good && r.text.includes('essential oil')));
});

test('dupes are cheaper, same category and share an active', () => {
  const p = byId('kiehls-ultra-facial-cream');
  const d = dupesFor(p, cat(p));
  assert.ok(d.length > 0, 'expected a cheaper pick for Kiehl’s');
  for (const x of d) {
    assert.ok(lowestPrice(x.product).price < lowestPrice(p).price);
    assert.ok((p.actives ?? []).includes(x.shared));
  }
});

test('no skin types listed → no skin-type reason, never an empty "loved by  skin" line', () => {
  const p = { ...byId('vanicream-daily-facial-moisturizer'), skinTypes: [] };
  const m = matchFor(p, DEFAULT_PROFILE);
  assert.ok(!m.reasons.some((r) => /skin, not|people with/.test(r.text)), JSON.stringify(m.reasons));
});
