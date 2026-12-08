// The seed runs against the live database, so its safety rules are tested here against a small
// in-memory stand-in that behaves like Postgres where it matters: "on delete cascade" from products
// to every table that points at them (including users' saved_products), and the unique
// (product_id, store) key on prices.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import seed from '../data/seed.json' with { type: 'json' };
import { apply, describe, plan } from '../scripts/seed-core.mjs';
import { fromRow } from '../lib/fromRow';

type Row = Record<string, any>;
const POINTS_AT_PRODUCTS = ['prices', 'reviews', 'expert_notes', 'videos', 'saved_products'];

function fakeDb(start: Record<string, Row[]>, opts: { missingColumn?: boolean; missingVideoColumns?: boolean; failInsertInto?: string } = {}) {
  const tables: Record<string, Row[]> = { products: [], prices: [], reviews: [], expert_notes: [], videos: [], saved_products: [], ...structuredClone(start) };
  let nextId = 1000;
  const writes: string[] = [];
  const del = (t: string, keep: (r: Row) => boolean) => {
    const gone = tables[t].filter((r) => !keep(r));
    tables[t] = tables[t].filter(keep);
    if (t === 'products') for (const c of POINTS_AT_PRODUCTS) del(c, (r) => !gone.some((g) => g.id === r.product_id)); // cascade
  };
  const from = (t: string) => {
    const filters: ((r: Row) => boolean)[] = [];
    let op: 'select' | 'delete' = 'select';
    let cols = '*';
    const q: any = {
      select(c: string) { cols = c; return q; },
      limit() { return q; },
      in(col: string, vals: unknown[]) { filters.push((r) => vals.includes(r[col])); return q; },
      eq(col: string, v: unknown) { filters.push((r) => r[col] === v); return q; },
      delete() { op = 'delete'; writes.push(`delete ${t}`); return q; },
      insert(rows: Row[]) {
        writes.push(`insert ${t}`);
        if (opts.failInsertInto === t) return Promise.resolve({ data: null, error: { message: `insert into ${t} failed` } });
        for (const r of rows) {
          if (t === 'prices' && tables.prices.some((x) => x.product_id === r.product_id && x.store === r.store)) {
            return Promise.resolve({ data: null, error: { message: 'duplicate key value violates unique constraint "prices_product_id_store_key"' } });
          }
        }
        tables[t].push(...rows.map((r) => ({ id: t === 'products' ? r.id : nextId++, ...r })));
        return Promise.resolve({ data: null, error: null });
      },
      upsert(rows: Row[], o: { onConflict: string }) {
        writes.push(`upsert ${t}`);
        const keys = o.onConflict.split(',');
        for (const r of rows) {
          const old = tables[t].find((x) => keys.every((k) => x[k] === r[k]));
          if (old) Object.assign(old, r);
          else tables[t].push({ id: t === 'products' ? r.id : nextId++, ...r });
        }
        return Promise.resolve({ data: null, error: null });
      },
      then(res: (v: unknown) => void, rej: (e: unknown) => void) {
        if (opts.missingVideoColumns && t === 'videos' && cols.includes('sponsor_reason')) {
          return Promise.resolve({ data: null, error: { message: 'column videos.sponsor_reason does not exist' } }).then(res, rej);
        }
        if (opts.missingColumn && t === 'products' && cols.includes('prices_checked')) {
          return Promise.resolve({ data: null, error: { message: 'column products.prices_checked does not exist' } }).then(res, rej);
        }
        const match = (r: Row) => filters.every((f) => f(r));
        if (op === 'delete') {
          del(t, (r) => !match(r));
          return Promise.resolve({ data: null, error: null }).then(res, rej);
        }
        return Promise.resolve({ data: tables[t].filter(match).map((r) => ({ ...r })), error: null }).then(res, rej);
      },
    };
    return q;
  };
  return { db: { from }, tables, writes };
}

const products = (seed as any).products as any[];
const moisturizers = products.filter((p) => p.category === 'Moisturizer');

// The live database today: the 10 moisturizers with their child rows, plus users who saved some.
function liveToday() {
  const t: Record<string, Row[]> = { products: [], prices: [], reviews: [], expert_notes: [], videos: [], saved_products: [] };
  let id = 1;
  for (const p of moisturizers) {
    t.products.push({ id: p.id, is_sample: false, name: p.name, updated_at: 'before' });
    for (const x of p.prices) t.prices.push({ id: id++, product_id: p.id, store: x.store, price: x.price - 1, url: x.url });
    t.prices.push({ id: id++, product_id: p.id, store: 'Old Store', price: 1, url: '' });
    for (const v of p.videos) t.videos.push({ id: id++, product_id: p.id, url: v.url });
    t.expert_notes.push({ id: id++, product_id: p.id, who: 'old' });
  }
  t.saved_products.push({ user_id: 'u1', product_id: moisturizers[0].id }, { user_id: 'u2', product_id: moisturizers[3].id }, { user_id: 'u2', product_id: moisturizers[9].id });
  return t;
}

test('seeding keeps every user’s saved products (no product is ever deleted)', async () => {
  const start = liveToday();
  const { db, tables, writes } = fakeDb(start);
  await apply(db, products, await plan(db, products));
  assert.deepEqual(tables.saved_products, start.saved_products);
  assert.ok(!writes.includes('delete products'), 'products are upserted, never deleted');
});

test('after seeding, all 29 products are there with exactly the prices, reviews, experts and videos in seed.json', async () => {
  const { db, tables } = fakeDb(liveToday());
  await apply(db, products, await plan(db, products));
  assert.equal(tables.products.length, products.length);
  for (const p of products) {
    const of = (t: string) => tables[t].filter((r) => r.product_id === p.id);
    assert.deepEqual(of('prices').map((r) => [r.store, r.price]).sort(), p.prices.map((x: any) => [x.store, x.price]).sort(), `${p.id} prices`);
    assert.equal(of('reviews').length, p.reviews.length, `${p.id} reviews`);
    assert.equal(of('expert_notes').length, p.experts.length, `${p.id} experts`);
    assert.deepEqual(of('videos').map((r) => r.url), p.videos.map((v: any) => v.url), `${p.id} videos`);
    const row = tables.products.find((r) => r.id === p.id)!;
    assert.equal(row.prices_checked ?? null, p.pricesChecked ?? null, `${p.id} prices_checked`);
    assert.deepEqual(row.ingredients, p.ingredients ?? null, `${p.id} ingredients`);
  }
});

test('running the seed twice gives the same result (no duplicate rows)', async () => {
  const { db, tables } = fakeDb(liveToday());
  await apply(db, products, await plan(db, products));
  const once = structuredClone(tables);
  await apply(db, products, await plan(db, products));
  for (const t of ['products', 'prices', 'reviews', 'expert_notes', 'videos', 'saved_products']) assert.equal(tables[t].length, once[t].length, t);
});

test('a failure half-way never leaves a product without its old videos', async () => {
  const { db, tables } = fakeDb(liveToday(), { failInsertInto: 'videos' });
  await assert.rejects(apply(db, products, await plan(db, products)), /videos/);
  for (const p of moisturizers) assert.ok(tables.videos.some((r) => r.product_id === p.id), `${p.id} still has videos`);
  assert.equal(tables.saved_products.length, 3);
});

test('a missing migration stops the seed before it writes anything', async () => {
  const { db, writes } = fakeDb(liveToday(), { missingColumn: true });
  await assert.rejects(plan(db, products), /prices_checked/);
  assert.deepEqual(writes, []);
});

test('a missing 0006 video migration also stops the seed before it writes anything', async () => {
  const { db, writes } = fakeDb(liveToday(), { missingVideoColumns: true });
  await assert.rejects(plan(db, products), /0006/);
  assert.deepEqual(writes, []);
});

test('old sample products are removed only when nobody saved them; products not in the file are left alone', async () => {
  const start = liveToday();
  start.products.push({ id: 'sample-a', is_sample: true }, { id: 'sample-b', is_sample: true }, { id: 'hand-added', is_sample: false });
  start.saved_products.push({ user_id: 'u3', product_id: 'sample-b' });
  const { db, tables } = fakeDb(start);
  const p = await plan(db, products);
  assert.deepEqual([p.removeSamples, p.keepSavedSamples, p.untouched], [['sample-a'], ['sample-b'], ['hand-added']]);
  await apply(db, products, p);
  const ids = tables.products.map((r) => r.id);
  assert.ok(!ids.includes('sample-a') && ids.includes('sample-b') && ids.includes('hand-added'));
  assert.ok(tables.saved_products.some((r) => r.product_id === 'sample-b'));
});

test('the dry-run summary says what will happen, and that user data is untouched', async () => {
  const { db, writes } = fakeDb(liveToday());
  const text = describe(await plan(db, products));
  assert.match(text, new RegExp(`10 updated in place, ${products.length - 10} added, 0 deleted`));
  assert.match(text, /saved products, profiles, shelves and routines: not touched/);
  assert.deepEqual(writes, [], 'planning writes nothing');
});

test('what the seed writes comes back as exactly the products in seed.json (as the live site reads them)', async () => {
  const { db, tables } = fakeDb(liveToday());
  await apply(db, products, await plan(db, products));
  // Shuffle child rows: the database doesn't promise any order, so the app must restore it.
  const shuffled = (rows: Row[]) => [...rows].sort(() => Math.random() - 0.5);
  // Drop empty values on both sides; a real value (including a rating turning into 0) still has to match.
  const clean = (v: unknown): unknown =>
    Array.isArray(v) ? v.map(clean) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).filter(([, x]) => x !== null && x !== undefined).map(([k, x]) => [k, clean(x)])) : v;
  for (const p of products) {
    const of = (t: string) => shuffled(tables[t].filter((r) => r.product_id === p.id));
    const row = { ...tables.products.find((r) => r.id === p.id), prices: of('prices'), reviews: of('reviews'), expert_notes: of('expert_notes'), videos: of('videos') };
    const got = { ...fromRow(row), tint: undefined }; // seed.json leaves tint to the database default
    assert.deepEqual(clean(got), clean(p), p.id);
  }
});
