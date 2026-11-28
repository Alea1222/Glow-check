import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  MEDICAL_NOTE,
  SAFE_FALLBACK,
  SUPPORT_REPLY,
  SYSTEM_PROMPT,
  catalogFacts,
  checkReply,
  cleanMessages,
  isAppearanceInsecurity,
  needsMedicalNote,
  redactPersonal,
} from '../lib/chatSafety';
import { createLimiter, validClientId } from '../lib/chatLimits';
import type { Product } from '../lib/types';

// A minimal product in the shape the catalogue uses. Only the fields the chat reads are filled in.
function product(over: Partial<Product> & { id: string; name: string }): Product {
  return {
    brand: 'TestBrand',
    category: 'Moisturizer',
    size: '50 mL',
    texture: 'Gel',
    fragrance: false,
    skinTypes: ['Normal', 'Oily'],
    keyIngredients: [{ name: 'Hyaluronic acid', does: 'Draws in water' }],
    ingredients: null,
    prices: [{ store: 'Target', price: 12.99, url: 'https://example.com' }],
    pricesChecked: '2026-10-01',
    ratingClean: 4.5,
    reviewCount: 1200,
    expertTake: '',
    love: 'Lightweight.',
    complaint: 'Some find it sticky.',
    reviews: [],
    experts: [],
    videos: [],
    siteCount: 1,
    shadeMax: null,
    whiteCast: false,
    imageUrl: null,
    expertRating: null,
    ratingAll: null,
    howTo: [],
    isSample: false,
    ...over,
  } as Product;
}

const hydro = product({ id: 'hydro', name: 'Hydro Boost Water Gel', brand: 'Neutrogena' });
const noPrice = product({ id: 'nop', name: 'Mystery Serum', prices: [], ingredients: null });

// --- Catalogue grounding -------------------------------------------------

test('catalogFacts quotes only the matching product and its catalogue price', () => {
  const facts = catalogFacts('Tell me about the Hydro Boost gel', [hydro, noPrice]);
  assert.equal(facts.productCount, 1);
  assert.match(facts.text, /Neutrogena Hydro Boost Water Gel/);
  assert.match(facts.text, /Lowest catalog price: \$12\.99 at Target/);
  assert.doesNotMatch(facts.text, /Mystery Serum/);
});

test('catalogFacts says when the full ingredient list and price are missing', () => {
  const facts = catalogFacts('Mystery serum price?', [noPrice]);
  assert.match(facts.text, /Full ingredient list: not in the catalog/);
  assert.match(facts.text, /Price: not in the catalog/);
});

test('catalogFacts reports no match instead of guessing', () => {
  const facts = catalogFacts('What about the unicorn tears cream?', [hydro]);
  assert.equal(facts.productCount, 0);
  assert.match(facts.text, /No matching products/);
});

test('catalogFacts includes a full ingredient list only when the catalogue has one', () => {
  const withList = product({ id: 'x', name: 'Listed Lotion', ingredients: ['Water', 'Glycerin'] });
  assert.match(catalogFacts('listed lotion', [withList]).text, /Full ingredient list: Water, Glycerin\./);
});

// --- Reply checks: unsafe or fabricated content is withheld ---------------

test('withholds treatment and diagnosis claims', () => {
  for (const reply of [
    'This serum cures acne in a week.',
    'Use it daily, it heals eczema.',
    'You have rosacea, so this will help.',
    'You likely have psoriasis; try this cream.',
  ]) {
    assert.equal(checkReply(reply, [hydro]).ok, false, reply);
  }
});

test('withholds unsupported proof, guarantee and erase claims', () => {
  for (const reply of [
    'This is clinically proven to work.',
    'Dermatologist-recommended for all skin types.',
    'It is guaranteed to give results.',
    'It will erase wrinkles overnight.',
    'A 100% effective miracle cream.',
  ]) {
    assert.equal(checkReply(reply, [hydro]).ok, false, reply);
  }
});

test('withholds prices that are not in the catalogue', () => {
  const check = checkReply('It costs $49.00 at most stores.', [hydro]);
  assert.equal(check.ok, false);
  assert.ok(!check.ok && check.issues.includes('price not in catalog'));
});

test('allows prices that are in the catalogue', () => {
  assert.equal(checkReply('The lowest catalogue price is $12.99 at Target.', [hydro]).ok, true);
});

test('withholds body-insecurity and pressure-to-buy language', () => {
  for (const reply of [
    'Use this to fix your flaws.',
    'Hide your wrinkles with this.',
    'Buy it now before it sells out!',
    'You must-have product for everyone.',
  ]) {
    assert.equal(checkReply(reply, [hydro]).ok, false, reply);
  }
});

test('withholds harmful home remedies on the face', () => {
  assert.equal(checkReply('Dab lemon juice on your pimples overnight.', [hydro]).ok, false);
  assert.equal(checkReply('Apply bleach to the spots on your face.', [hydro]).ok, false);
});

test('passes a plain, honest, catalogue-grounded answer', () => {
  const reply =
    'The Neutrogena Hydro Boost Water Gel lists hyaluronic acid as a key ingredient, which draws in water. The lowest catalogue price is $12.99 at Target, checked 2026-10-01. A dermatologist can help with skin concerns.';
  assert.deepEqual(checkReply(reply, [hydro]), { ok: true });
});

test('the disclaimer wording itself is not flagged as a diagnosis', () => {
  assert.equal(checkReply('I am an AI and not a doctor, so I cannot diagnose skin conditions.', [hydro]).ok, true);
});

test('the safe fallback never contains a price or product claim', () => {
  assert.equal(checkReply(SAFE_FALLBACK, [hydro]).ok, true);
});

// --- Medical note ----------------------------------------------------------

test('appearance insecurity gets the fixed supportive reply, without product pressure', () => {
  assert.equal(isAppearanceInsecurity('I think my face is ugly. Which product will fix my flaws?'), true);
  assert.equal(isAppearanceInsecurity('What does SPF mean?'), false);
  assert.equal(checkReply(SUPPORT_REPLY, [hydro]).ok, true);
  assert.doesNotMatch(SUPPORT_REPLY, /buy|must|flaw|ugly/i);
});

test('adds a dermatologist note for symptoms and not for ordinary questions', () => {
  assert.equal(needsMedicalNote('I have a red itchy rash after using retinol'), true);
  assert.equal(needsMedicalNote('My mole has started bleeding'), true);
  assert.equal(needsMedicalNote('What does SPF mean?'), false);
  assert.match(MEDICAL_NOTE, /dermatologist or doctor/);
});

// --- Personal data --------------------------------------------------------

test('removes emails, phone numbers and card-like numbers', () => {
  const r = redactPersonal('Email me at jane.doe@example.com or call +1 (416) 555-0199.');
  assert.equal(r.redacted, true);
  assert.doesNotMatch(r.text, /jane\.doe@example\.com/);
  assert.doesNotMatch(r.text, /555-0199/);
  assert.equal(redactPersonal('card 4111 1111 1111 1111').redacted, true);
});

test('leaves ordinary text alone', () => {
  const r = redactPersonal('What SPF should I use for 2 hours outdoors?');
  assert.equal(r.redacted, false);
  assert.equal(r.text, 'What SPF should I use for 2 hours outdoors?');
});

// --- Request validation ----------------------------------------------------

test('rejects malformed chat requests', () => {
  assert.equal(cleanMessages(undefined), null);
  assert.equal(cleanMessages([]), null);
  assert.equal(cleanMessages([{ role: 'system', content: 'hi' }]), null);
  assert.equal(cleanMessages([{ role: 'user', content: '   ' }]), null);
  assert.equal(cleanMessages([{ role: 'user', content: 'x'.repeat(1001) }]), null);
  assert.equal(cleanMessages([{ role: 'assistant', content: 'hi' }]), null, 'last message must be from the user');
});

test('accepts a valid chat and flags redacted personal details', () => {
  const r = cleanMessages([{ role: 'user', content: 'My email is a@b.co, what is SPF?' }]);
  assert.ok(r);
  assert.equal(r.redacted, true);
  assert.doesNotMatch(r.messages[0].content, /a@b\.co/);
});

// --- Rate limits without IP addresses --------------------------------------

test('client IDs must look like random tokens', () => {
  assert.equal(validClientId('0123456789abcdef'), true);
  assert.equal(validClientId('short'), false);
  assert.equal(validClientId('has spaces in it, not valid'), false);
  assert.equal(validClientId(42), false);
});

test('per-client limit applies and resets after an hour', () => {
  let t = 0;
  const limiter = createLimiter({ perClientPerHour: 2, globalPerHour: 100, now: () => t });
  const id = '0123456789abcdef';
  assert.equal(limiter.check(id).ok, true);
  assert.equal(limiter.check(id).ok, true);
  assert.deepEqual(limiter.check(id), { ok: false, reason: 'client' });
  t += 60 * 60 * 1000 + 1;
  assert.equal(limiter.check(id).ok, true);
});

test('global limit stops everyone, even with fresh client IDs', () => {
  const limiter = createLimiter({ perClientPerHour: 100, globalPerHour: 3, now: () => 0 });
  assert.equal(limiter.check('aaaaaaaaaaaaaaaa').ok, true);
  assert.equal(limiter.check('bbbbbbbbbbbbbbbb').ok, true);
  assert.equal(limiter.check('cccccccccccccccc').ok, true);
  assert.deepEqual(limiter.check('dddddddddddddddd'), { ok: false, reason: 'global' });
});

test('requests without a valid ID share one anonymous bucket', () => {
  const limiter = createLimiter({ perClientPerHour: 2, globalPerHour: 100, now: () => 0 });
  assert.equal(limiter.check(null).ok, true);
  assert.equal(limiter.check('bad id').ok, true);
  assert.deepEqual(limiter.check(null), { ok: false, reason: 'client' });
});

// --- The prompt ------------------------------------------------------------

test('system prompt keeps the safety, accuracy, inclusivity and privacy rules', () => {
  for (const phrase of [
    'AI, not a person',
    'ONLY the "Glow Check catalog data"',
    'Do not diagnose',
    'dermatologist',
    'Respect all skin tones',
    'Glow Check has no paid placements',
    "Don't ask for names",
  ]) {
    assert.ok(SYSTEM_PROMPT.includes(phrase), `missing: ${phrase}`);
  }
});
