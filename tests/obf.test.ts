// Tests for the Open Beauty Facts suggestion helper (lib/obf.ts).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TimedCache, cleanSuggestions, obfSearchUrl, toSuggestion } from '../lib/obf';

test('a raw product becomes a suggestion with brand, name and photo', () => {
  const s = toSuggestion({
    code: '3337875904285',
    product_name: '  Intensive   Moisturizing Lotion ',
    brands: 'CeraVe, L’Oréal',
    image_front_url: 'https://images.openbeautyfacts.org/images/products/333/front_en.3.400.jpg',
  });
  assert.deepEqual(s, {
    code: '3337875904285',
    name: 'Intensive Moisturizing Lotion',
    brand: 'CeraVe',
    imageUrl: 'https://images.openbeautyfacts.org/images/products/333/front_en.3.400.jpg',
  });
});

test('products without a name or barcode are dropped, and photos from other sites are not used', () => {
  assert.equal(toSuggestion({ code: '1', product_name: '' }), null);
  assert.equal(toSuggestion({ product_name: 'No code' }), null);
  const s = toSuggestion({ code: '2', product_name: 'Other site photo', image_front_url: 'https://evil.example/x.jpg' });
  assert.equal(s?.imageUrl, null);
  assert.equal(s?.brand, '');
});

test('repeated barcodes appear once', () => {
  const out = cleanSuggestions([
    { code: 'a', product_name: 'One' },
    { code: 'a', product_name: 'One again' },
    { code: 'b', product_name: 'Two' },
    null,
  ]);
  assert.deepEqual(out.map((x) => x.code), ['a', 'b']);
});

test('cached searches expire after the time limit', () => {
  const c = new TimedCache<string>(1000, 2);
  c.set('a', 'A', 0);
  assert.equal(c.get('a', 500), 'A');
  assert.equal(c.get('a', 1500), undefined);
});

test('the cache keeps only a few searches', () => {
  const c = new TimedCache<number>(60_000, 2);
  c.set('a', 1, 0);
  c.set('b', 2, 0);
  c.set('c', 3, 0);
  assert.equal(c.get('a', 0), undefined);
  assert.equal(c.get('c', 0), 3);
});

test('the search address asks only for the fields the app uses', () => {
  const url = obfSearchUrl('glow cream');
  assert.match(url, /fields=code%2Cproduct_name%2Cbrands%2Cimage_front_url/);
  assert.match(url, /search_terms=glow\+cream/);
});
