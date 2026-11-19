// Tests for the optional quiz answers (concerns, climate, finish).
// Key promises:
//  - A skipped question changes nothing.
//  - Every change to a personal match comes with a reason, and the points on
//    those reasons add up to the change exactly.
//  - Explicit finish choices weigh more than the ingredient guess, which weighs
//    more than climate.
//  - The Glow Score is never involved.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import seed from '../data/seed.json' with { type: 'json' };
import { CLIMATE_POINTS, CONCERN_POINTS, CONCERNS, FINISH_POINTS, FINISHES, CLIMATES, concernReason, textureFinish } from '../lib/concerns';
import { DEFAULT_PROFILE } from '../lib/constants';
import { matchFor } from '../lib/scoring';
import type { Product, Profile } from '../lib/types';

const all = (seed as unknown as { products: Product[] }).products;
const byId = (id: string) => all.find((p) => p.id === id)!;

const NEUTROGENA = 'neutrogena-hydro-boost-water-gel'; // light gel, fragranced, hyaluronic acid + glycerin
const FIRST_AID = 'first-aid-beauty-ultra-repair-cream'; // rich cream, essential oils, ceramides
const VANICREAM = 'vanicream-daily-facial-moisturizer'; // light lotion, fragrance-free, no essential oils

// Profiles written before the optional questions existed (no new keys at all).
const LEGACY_PROFILES: Record<string, Profile> = {
  default: { ...DEFAULT_PROFILE, concerns: undefined, climate: undefined, finishes: undefined } as Profile,
  dryTightBudget: {
    displayName: '', skin: 'Dry', midday: 'Tight', shade: 8, undertone: 'Neutral', scents: ['Unscented'], avoid: ['Fragrance'],
    budget: 'Under $15', hideSponsored: true, onboarded: true,
  },
  sensitiveOily: {
    displayName: '', skin: 'Sensitive', midday: 'Very shiny', shade: 4, undertone: 'Neutral', scents: [], avoid: ['Essential oils'],
    budget: 'Any', hideSponsored: true, onboarded: true,
  },
};

// Match scores recorded from the app BEFORE the optional questions existed (commit 915c4d8).
const BASELINE: Record<string, Record<string, number>> = {
  default: {
    'neutrogena-hydro-boost-water-gel': 57, 'cerave-pm-facial-moisturizing-lotion': 76, 'la-roche-posay-toleriane-double-repair': 76,
    'vanicream-daily-facial-moisturizer': 57, 'the-ordinary-nmf-ha': 76, 'first-aid-beauty-ultra-repair-cream': 57,
    'clinique-dramatically-different-moisturizing-gel': 57, 'kiehls-ultra-facial-cream': 76, 'drunk-elephant-protini-polypeptide-cream': 57,
    'tatcha-the-water-cream': 57,
  },
  dryTightBudget: {
    'neutrogena-hydro-boost-water-gel': 20, 'cerave-pm-facial-moisturizing-lotion': 69, 'la-roche-posay-toleriane-double-repair': 50,
    'vanicream-daily-facial-moisturizer': 50, 'the-ordinary-nmf-ha': 69, 'first-aid-beauty-ultra-repair-cream': 63,
    'clinique-dramatically-different-moisturizing-gel': 31, 'kiehls-ultra-facial-cream': 63, 'drunk-elephant-protini-polypeptide-cream': 31,
    'tatcha-the-water-cream': 20,
  },
  sensitiveOily: {
    'neutrogena-hydro-boost-water-gel': 63, 'cerave-pm-facial-moisturizing-lotion': 63, 'la-roche-posay-toleriane-double-repair': 82,
    'vanicream-daily-facial-moisturizer': 82, 'the-ordinary-nmf-ha': 63, 'first-aid-beauty-ultra-repair-cream': 31,
    'clinique-dramatically-different-moisturizing-gel': 63, 'kiehls-ultra-facial-cream': 57, 'drunk-elephant-protini-polypeptide-cream': 63,
    'tatcha-the-water-cream': 63,
  },
};

const base = (id: string, key: keyof typeof LEGACY_PROFILES) => BASELINE[key][id];
// The products the baseline was recorded for (products added later have no "before" to compare to).
const baselined = all.filter((p) => p.id in BASELINE.default);
// "Before" for any product: the recorded baseline, or (for products added later) its match with the optional answers skipped.
const before = (p: Product, key: keyof typeof LEGACY_PROFILES) => BASELINE[key][p.id] ?? matchFor(p, LEGACY_PROFILES[key]).match;
const withAnswers = (key: keyof typeof LEGACY_PROFILES, extra: Partial<Profile>): Profile => ({ ...LEGACY_PROFILES[key], ...extra } as Profile);
const pointsOf = (reasons: { good: boolean; points?: number }[]) => reasons.reduce((s, r) => s + (r.points ?? (r.good ? 6 : -13)), 0);
const optionalPoints = (reasons: { text: string; points?: number }[]) =>
  reasons.filter((r) => r.points !== undefined).reduce((s, r) => s + (r.points ?? 0), 0);

// ---- skipping ----

test('profiles without the optional answers keep every match exactly as before', () => {
  assert.equal(baselined.length, Object.keys(BASELINE.default).length, 'every baselined product is still in the seed');
  for (const key of Object.keys(LEGACY_PROFILES) as (keyof typeof LEGACY_PROFILES)[]) {
    for (const p of baselined) {
      assert.equal(matchFor(p, LEGACY_PROFILES[key]).match, base(p.id, key), `${key} / ${p.id}`);
    }
  }
});

test('empty optional answers (the "skipped" state) keep every match exactly as before', () => {
  for (const key of Object.keys(LEGACY_PROFILES) as (keyof typeof LEGACY_PROFILES)[]) {
    const skipped = withAnswers(key, { concerns: [], climate: '', finishes: [] });
    for (const p of baselined) {
      const m = matchFor(p, skipped);
      assert.equal(m.match, base(p.id, key), `${key} / ${p.id}`);
      assert.ok(!m.reasons.some((r) => r.points !== undefined), `${key} / ${p.id} has a reason from a skipped question`);
    }
  }
});

test('default profile ships with the optional answers empty', () => {
  assert.deepEqual(DEFAULT_PROFILE.concerns, []);
  assert.equal(DEFAULT_PROFILE.climate, '');
  assert.deepEqual(DEFAULT_PROFILE.finishes, []);
});

test('"Mixed" climate changes nothing', () => {
  for (const p of baselined) {
    assert.equal(matchFor(p, withAnswers('default', { climate: 'Mixed' })).match, base(p.id, 'default'), p.id);
  }
});

// ---- concerns (cautious: a small nudge, never a promise) ----

test('a matching concern nudges the match up by the concern amount and says "sometimes used"', () => {
  const p = byId(NEUTROGENA); // hyaluronic acid is sometimes used for dryness
  const m = matchFor(p, withAnswers('default', { concerns: ['Dryness'] }));
  assert.equal(m.match, base(p.id, 'default') + CONCERN_POINTS);
  const r = m.reasons.find((x) => x.points === CONCERN_POINTS);
  assert.ok(r, 'expected a concern reason');
  assert.equal(r.text, 'Contains hyaluronic acid, sometimes used for dryness');
  assert.ok(!/works|will|guarantee|clear|fix|cure/i.test(r.text), 'wording must not promise results');
});

test('a concern the product does not target is not a penalty', () => {
  const p = byId(NEUTROGENA); // no acne or redness ingredients
  assert.equal(matchFor(p, withAnswers('default', { concerns: ['Breakouts'] })).match, base(p.id, 'default'));
});

test('sensitivity counts fragrance-free products, not fragranced ones', () => {
  const free = byId(VANICREAM);
  assert.equal(matchFor(free, withAnswers('default', { concerns: ['Sensitivity'] })).match, base(free.id, 'default') + CONCERN_POINTS);
  const scented = byId(NEUTROGENA);
  assert.equal(matchFor(scented, withAnswers('default', { concerns: ['Sensitivity'] })).match, base(scented.id, 'default'));
});

test('concerns never lower any match, and several concerns add only one reason', () => {
  for (const c of CONCERNS) {
    for (const p of all) {
      assert.ok(matchFor(p, withAnswers('default', { concerns: [c] })).match >= before(p, 'default'), `${c} / ${p.id}`);
    }
  }
  const many = matchFor(byId(NEUTROGENA), withAnswers('default', { concerns: [...CONCERNS] }));
  assert.equal(many.reasons.filter((r) => r.points === CONCERN_POINTS).length, 1);
});

test('concern wording names the ingredient and stays cautious', () => {
  assert.equal(concernReason(byId(NEUTROGENA), ['Dryness']), 'Contains hyaluronic acid, sometimes used for dryness');
  assert.equal(concernReason(byId(NEUTROGENA), ['Breakouts']), null);
  assert.equal(concernReason(byId(NEUTROGENA), []), null);
});

// ---- climate (small, one-way, never a penalty) ----

test('climate only nudges up, by the small climate amount, and never penalises', () => {
  const light = matchFor(byId(NEUTROGENA), withAnswers('default', { climate: 'Humid' }));
  assert.equal(light.match, base(NEUTROGENA, 'default') + CLIMATE_POINTS);

  const rich = matchFor(byId(FIRST_AID), withAnswers('default', { climate: 'Humid' }));
  assert.equal(rich.match, base(FIRST_AID, 'default'), 'a rich cream in humid weather is not penalised');

  for (const climate of ['Dry', 'Cold'] as const) {
    const richDry = matchFor(byId(FIRST_AID), withAnswers('default', { climate }));
    assert.equal(richDry.match, base(FIRST_AID, 'default') + CLIMATE_POINTS, climate);
    const lightDry = matchFor(byId(NEUTROGENA), withAnswers('default', { climate }));
    assert.equal(lightDry.match, base(NEUTROGENA, 'default'), `${climate}: a light gel is not penalised`);
  }
});

test('climate is weaker than an explicit finish choice, which is weaker than nothing else', () => {
  assert.ok(CLIMATE_POINTS < CONCERN_POINTS);
  assert.ok(CONCERN_POINTS < FINISH_POINTS);
});

// ---- finish (explicit choice, strongest optional signal) ----

test('a chosen finish raises the match by the finish amount; a different one lowers it by the same', () => {
  const rich = byId(FIRST_AID);
  const liked = matchFor(rich, withAnswers('default', { finishes: ['Rich'] }));
  assert.equal(liked.match, base(rich.id, 'default') + FINISH_POINTS);
  assert.ok(liked.reasons.some((r) => r.good && r.points === FINISH_POINTS && r.text.includes('rich')));

  const other = matchFor(rich, withAnswers('default', { finishes: ['Light'] }));
  assert.equal(other.match, base(rich.id, 'default') - FINISH_POINTS);
  assert.ok(other.reasons.some((r) => !r.good && r.points === -FINISH_POINTS && r.text.includes('Not one of your chosen')));
});

test('an explicit finish choice outweighs climate for the same product', () => {
  const p = byId(NEUTROGENA);
  const finishOnly = matchFor(p, withAnswers('default', { finishes: ['Light'] })).match;
  const climateOnly = matchFor(p, withAnswers('default', { climate: 'Humid' })).match;
  assert.ok(finishOnly - base(p.id, 'default') > climateOnly - base(p.id, 'default'));
});

test('texture is sorted into finishes', () => {
  assert.equal(textureFinish('Lightweight lotion'), 'Light');
  assert.equal(textureFinish('Light gel-cream'), 'Light');
  assert.equal(textureFinish('Silky cream'), 'Creamy');
  assert.equal(textureFinish('Rich cream'), 'Rich');
  assert.equal(textureFinish('Foam'), null);
  assert.deepEqual([...FINISHES], ['Light', 'Creamy', 'Rich']);
  assert.deepEqual([...CLIMATES], ['Humid', 'Dry', 'Cold', 'Mixed']);
});

// ---- guardrails ----

test('matches stay within 20–98 even with every answer set', () => {
  const everything = withAnswers('default', { concerns: [...CONCERNS], climate: 'Humid', finishes: ['Light', 'Creamy', 'Rich'] });
  for (const p of all) {
    const m = matchFor(p, everything).match;
    assert.ok(m >= 20 && m <= 98, `${p.id} match ${m}`);
  }
});

test('every change caused by optional answers is exactly explained by its reasons', () => {
  const answers = withAnswers('default', { concerns: ['Dryness'], climate: 'Dry', finishes: ['Rich'] });
  for (const p of all) {
    const m = matchFor(p, answers);
    const change = m.match - before(p, 'default');
    // Reasons from the optional answers must add up to the whole change.
    assert.equal(change, optionalPoints(m.reasons), `${p.id}: change ${change} is not explained by its reasons`);
  }
});
