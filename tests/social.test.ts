import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SAMPLE_FEED, SAMPLE_PROFILES, sampleProfile } from '../app/community/sampleData';
import {
  missingIds,
  EMPTY_SOCIAL,
  acceptRequest,
  addToRanking,
  canSeeContent,
  followStatus,
  moveItem,
  rankableIn,
  readSocial,
  removeFromRanking,
  requestFollow,
  reorderRanking,
  sanitizeSocial,
  searchProfiles,
  unfollow,
  validUsername,
  writeSocial,
  SOCIAL_KEY,
  type SocialState,
} from '../lib/social';
import type { Product } from '../lib/types';

// The catalogue as the app reads it: seed.json products are catalogue rows (owner null).
const catalogue: Product[] = JSON.parse(readFileSync('data/seed.json', 'utf8')).products;
const byId = new Map(catalogue.map((p) => [p.id, p]));

test('every sample profile points only at real catalogue product ids', () => {
  for (const p of SAMPLE_PROFILES) {
    const ids = [
      ...p.favourites,
      ...p.rankings.flatMap((r) => r.productIds),
      ...p.collections.flatMap((c) => c.productIds),
      ...(p.recommendations ?? []).map((r) => r.productId),
    ];
    for (const id of ids) assert.ok(byId.has(id), `${p.username} refers to unknown product id ${id}`);
  }
});

test('sample rankings only list products in the category they are named for', () => {
  for (const p of SAMPLE_PROFILES) {
    for (const r of p.rankings) {
      for (const id of r.productIds) assert.equal(byId.get(id)!.category, r.category, `${p.username}: ${id} is not a ${r.category}`);
    }
  }
});

test('sample feed items point at real products and real demo people', () => {
  for (const f of SAMPLE_FEED) {
    assert.ok(byId.has(f.productId), `feed refers to unknown product ${f.productId}`);
    assert.ok(sampleProfile(f.username), `feed refers to unknown person ${f.username}`);
  }
});

test('sample people are the five fictional demo profiles, with realistic names', () => {
  assert.deepEqual(
    SAMPLE_PROFILES.map((p) => p.username).sort(),
    ['chloe_bennett', 'jasmine_lee', 'maya_chen', 'olivia_park', 'sofia_rivera'],
  );
  for (const p of SAMPLE_PROFILES) assert.ok(!/demo|creator one|creator two/i.test(p.displayName), `${p.username} has a placeholder name`);
});

test('usernames: 3–24 lower-case letters, digits or underscores', () => {
  assert.equal(validUsername('maya_01'), true);
  assert.equal(validUsername('ab'), false);
  assert.equal(validUsername('Maya'), false);
  assert.equal(validUsername('has space'), false);
  assert.equal(validUsername('x'.repeat(25)), false);
});

test('reading saved data keeps valid fields and drops bad ones', () => {
  const clean = sanitizeSocial({
    follows: ['maya_chen', 'maya_chen', 42],
    requested: 'nope',
    rankings: { Moisturizer: ['a', 'a', 'b'], Empty: [] },
    me: { username: 'Bad Name!', bio: 'x'.repeat(200) },
  });
  assert.deepEqual(clean.follows, ['maya_chen']);
  assert.deepEqual(clean.requested, []);
  assert.deepEqual(clean.rankings, { Moisturizer: ['a', 'b'] });
  assert.equal(clean.me.username, '');
  assert.equal(clean.me.bio.length, 160);
});

test('corrupt or missing storage gives the empty state without throwing', () => {
  assert.deepEqual(readSocial(undefined), EMPTY_SOCIAL);
  assert.deepEqual(readSocial({ getItem: () => '{not json' }), EMPTY_SOCIAL);
  assert.deepEqual(readSocial({ getItem: () => null }), EMPTY_SOCIAL);
  assert.doesNotThrow(() => writeSocial({ setItem: () => { throw new Error('full'); } }, EMPTY_SOCIAL));
});

test('round trip through storage uses the social key only', () => {
  const store = new Map<string, string>();
  const storage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) };
  const state = requestFollow(EMPTY_SOCIAL, sampleProfile('maya_chen')!);
  writeSocial(storage, state);
  assert.deepEqual([...store.keys()], [SOCIAL_KEY]);
  assert.deepEqual(readSocial(storage).follows, ['maya_chen']);
});

test('public profiles are followed at once; private ones need the request accepted', () => {
  const maya = sampleProfile('maya_chen')!;
  const jo = sampleProfile('olivia_park')!;
  let s: SocialState = EMPTY_SOCIAL;
  s = requestFollow(s, maya);
  assert.equal(followStatus(s, maya), 'following');
  assert.equal(canSeeContent(s, maya), true);

  s = requestFollow(s, jo);
  assert.equal(followStatus(s, jo), 'requested');
  assert.equal(canSeeContent(s, jo), false, 'a pending request shows nothing');

  s = acceptRequest(s, jo);
  assert.equal(followStatus(s, jo), 'following');
  assert.equal(canSeeContent(s, jo), true);

  s = unfollow(s, jo);
  assert.equal(followStatus(s, jo), 'none');
  assert.equal(canSeeContent(s, jo), false, 'a private profile hides again after unfollowing');
});

test('following twice does nothing extra', () => {
  const maya = sampleProfile('maya_chen')!;
  const once = requestFollow(EMPTY_SOCIAL, maya);
  assert.equal(requestFollow(once, maya), once);
});

test('search matches name, username and bio, and can filter by kind', () => {
  assert.equal(searchProfiles(SAMPLE_PROFILES, '').length, SAMPLE_PROFILES.length);
  assert.deepEqual(searchProfiles(SAMPLE_PROFILES, 'olivia_park').map((p) => p.username), ['olivia_park']);
  assert.ok(searchProfiles(SAMPLE_PROFILES, 'sensitive').some((p) => p.username === 'chloe_bennett'));
  assert.ok(searchProfiles(SAMPLE_PROFILES, 'CREATOR ONE').every((p) => p.kind === 'creator'));
  assert.ok(searchProfiles(SAMPLE_PROFILES, '', 'creator').every((p) => p.kind === 'creator'));
  assert.equal(searchProfiles(SAMPLE_PROFILES, 'zzz-no-match').length, 0);
});

test('moving items up and down keeps the list and ignores out-of-range moves', () => {
  assert.deepEqual(moveItem(['a', 'b', 'c'], 1, -1), ['b', 'a', 'c']);
  assert.deepEqual(moveItem(['a', 'b', 'c'], 1, 1), ['a', 'c', 'b']);
  assert.deepEqual(moveItem(['a', 'b'], 0, -1), ['a', 'b']);
  assert.deepEqual(moveItem(['a', 'b'], 1, 1), ['a', 'b']);
});

test('rankings: add once, reorder, remove and drop empty categories', () => {
  let s = addToRanking(EMPTY_SOCIAL, 'Moisturizer', 'neutrogena-hydro-boost-water-gel');
  s = addToRanking(s, 'Moisturizer', 'tatcha-the-water-cream');
  s = addToRanking(s, 'Moisturizer', 'neutrogena-hydro-boost-water-gel');
  assert.deepEqual(s.rankings.Moisturizer, ['neutrogena-hydro-boost-water-gel', 'tatcha-the-water-cream']);

  s = reorderRanking(s, 'Moisturizer', 1, -1);
  assert.deepEqual(s.rankings.Moisturizer, ['tatcha-the-water-cream', 'neutrogena-hydro-boost-water-gel']);

  s = removeFromRanking(s, 'Moisturizer', 'tatcha-the-water-cream');
  s = removeFromRanking(s, 'Moisturizer', 'neutrogena-hydro-boost-water-gel');
  assert.equal('Moisturizer' in s.rankings, false);
});

test('you can only rank products you have saved, in that category', () => {
  const saved = ['neutrogena-hydro-boost-water-gel', 'laneige-lip-sleeping-mask'];
  assert.deepEqual(rankableIn('Moisturizer', saved, catalogue).map((p) => p.id), ['neutrogena-hydro-boost-water-gel']);
  assert.deepEqual(rankableIn('Lip balm', [], catalogue), []);
});

test('ids missing from the live catalogue are reported, not silently hidden', () => {
  const maya = sampleProfile('maya_chen')!;
  assert.deepEqual(missingIds(maya, catalogue), []);
  const withoutLaneige = catalogue.filter((p) => p.id !== 'laneige-lip-sleeping-mask');
  assert.deepEqual(missingIds(maya, withoutLaneige), ['laneige-lip-sleeping-mask']);
});
