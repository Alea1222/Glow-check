// Tests for Stage 2 Shelf sync (lib/shelfSync.ts), using an in-memory store that
// behaves like the database: versions go up by one on every change, and stale updates are refused.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  SyncNetworkError,
  SyncRejectedError,
  emptySync,
  pendingCount,
  planFirstSync,
  queueAdd,
  queueDeleteProduct,
  queueProductEdit,
  queueRemove,
  queueShelf,
  resolveKeepMine,
  resolveUseTheirs,
  runQueue,
  sameEntry,
  type ShelfRow,
  type ShelfStore,
  type SyncState,
} from '../lib/shelfSync';
import { makeCustomProduct } from '../lib/custom';
import type { ShelfEntry } from '../lib/shelf';
import type { Product } from '../lib/types';

type Stored = { entry: ShelfEntry; version: number };

/** An in-memory stand-in for the database. Set `down` to simulate a lost connection. */
class FakeStore implements ShelfStore {
  rows = new Map<string, Stored>();
  products = new Map<string, { product: Product; updatedAt: string }>();
  down = false;
  failNext: Error | null = null;
  clock = 1;

  private check() {
    if (this.down) throw new SyncNetworkError('offline');
    if (this.failNext) {
      const e = this.failNext;
      this.failNext = null;
      throw e;
    }
  }

  async getShelfRow(id: string): Promise<ShelfRow | null> {
    this.check();
    const r = this.rows.get(id);
    return r ? { product_id: id, status: r.entry.status, routine: r.entry.routine, left_pct: r.entry.left ?? null, watch_from: r.entry.watchFrom ?? null, version: r.version } : null;
  }
  async updateShelfRow(id: string, entry: ShelfEntry, version: number): Promise<number | null> {
    this.check();
    const r = this.rows.get(id);
    if (!r || r.version !== version) return null;
    this.rows.set(id, { entry, version: version + 1 });
    return version + 1;
  }
  async insertShelfRow(id: string, entry: ShelfEntry): Promise<number | null> {
    this.check();
    if (this.rows.has(id)) return null;
    this.rows.set(id, { entry, version: 1 });
    return 1;
  }
  async deleteShelfRow(id: string, version: number): Promise<boolean> {
    this.check();
    const r = this.rows.get(id);
    if (!r) return true;
    if (r.version !== version) return false;
    this.rows.delete(id);
    return true;
  }
  async addProduct(product: Product, entry: ShelfEntry): Promise<{ id: string; updatedAt: string | null }> {
    this.check();
    const updatedAt = `t${this.clock++}`;
    this.products.set(product.id, { product, updatedAt });
    if (!this.rows.has(product.id)) this.rows.set(product.id, { entry, version: 1 });
    return { id: product.id, updatedAt };
  }
  async updateProduct(product: Product, baseUpdatedAt: string | null): Promise<string | null> {
    this.check();
    const cur = this.products.get(product.id);
    if (!cur || (baseUpdatedAt !== null && cur.updatedAt !== baseUpdatedAt)) return null;
    const next = `t${this.clock++}`;
    this.products.set(product.id, { product, updatedAt: next });
    return next;
  }
  async deleteProduct(id: string): Promise<void> {
    this.check();
    this.products.delete(id);
    this.rows.delete(id);
  }
}

const later: ShelfEntry = { status: 'later', routine: [] };
const using: ShelfEntry = { status: 'using', routine: ['morning'], left: 60 };
const owned: ShelfEntry = { status: 'owned', routine: [] };
const mine = (id: string) => makeCustomProduct({ brand: 'Me', name: id, category: 'Serum' }, `custom:${id}`);

test('a change is saved to the database in order', async () => {
  const store = new FakeStore();
  let state = queueShelf(emptySync(), 'cerave', using);
  state = queueShelf(state, 'vanicream', owned);
  const r = await runQueue(store, state);
  assert.equal(r.state.queue.length, 0);
  assert.equal(r.applied, 2);
  assert.deepEqual(store.rows.get('cerave')?.entry, using);
  assert.equal(store.rows.get('vanicream')?.version, 1);
});

test('several changes to one product are merged into one send', async () => {
  let state = queueShelf(emptySync(), 'cerave', later);
  state = queueShelf(state, 'cerave', using);
  state = queueShelf(state, 'cerave', owned);
  assert.equal(state.queue.length, 1);
  const store = new FakeStore();
  const r = await runQueue(store, state);
  assert.deepEqual(store.rows.get('cerave')?.entry, owned);
  assert.equal(r.applied, 1);
});

test('a change from another device is never overwritten silently', async () => {
  const store = new FakeStore();
  // This device learned version 1; another device then moved the product on.
  store.rows.set('cerave', { entry: later, version: 1 });
  let state: SyncState = { ...emptySync(), versions: { cerave: 1 } };
  state = queueShelf(state, 'cerave', using);
  store.rows.set('cerave', { entry: owned, version: 2 }); // the other device changed it

  const r = await runQueue(store, state);
  assert.ok(r.conflict, 'a conflict is reported');
  assert.deepEqual(r.conflict?.theirs, owned);
  assert.deepEqual(r.conflict?.mine, using);
  assert.equal(r.state.queue.length, 1, 'the change is kept, not dropped');
  assert.deepEqual(store.rows.get('cerave')?.entry, owned, 'the database still has the other device’s value');
});

test('keeping this device’s version sends it again based on the latest version', async () => {
  const store = new FakeStore();
  store.rows.set('cerave', { entry: owned, version: 2 });
  let state: SyncState = { ...emptySync(), versions: { cerave: 1 } };
  state = queueShelf(state, 'cerave', using);
  const first = await runQueue(store, state);
  assert.ok(first.conflict);
  const resolved = resolveKeepMine(first.state, first.conflict!);
  const second = await runQueue(store, resolved);
  assert.equal(second.conflict, null);
  assert.deepEqual(store.rows.get('cerave')?.entry, using);
});

test('using the other device’s version drops this device’s pending change', async () => {
  const store = new FakeStore();
  store.rows.set('cerave', { entry: owned, version: 2 });
  let state: SyncState = { ...emptySync(), versions: { cerave: 1 } };
  state = queueShelf(state, 'cerave', using);
  const first = await runQueue(store, state);
  const resolved = resolveUseTheirs(first.state, first.conflict!);
  assert.equal(resolved.queue.length, 0);
  assert.equal(resolved.versions.cerave, 2);
  assert.deepEqual(store.rows.get('cerave')?.entry, owned);
});

test('a retry after a lost reply does not apply the change twice', async () => {
  const store = new FakeStore();
  let state = queueShelf(emptySync(), 'cerave', using);
  // The change reaches the database, but the reply is lost, so the app still thinks it's pending.
  const sentTwice = await runQueue(store, state);
  assert.equal(sentTwice.applied, 1);
  const again = await runQueue(store, state); // same queue as before the reply was lost
  assert.equal(again.conflict, null, 'replaying a finished change is not a conflict');
  assert.equal(store.rows.get('cerave')?.version, 1, 'the replay did not change the row again');
});

test('when the network is down the queue is kept and sent later', async () => {
  const store = new FakeStore();
  let state = queueShelf(emptySync(), 'cerave', using);
  store.down = true;
  const offline = await runQueue(store, state);
  assert.equal(offline.offline, true);
  assert.equal(offline.state.queue.length, 1);
  store.down = false;
  const online = await runQueue(store, offline.state);
  assert.equal(online.state.queue.length, 0);
  assert.deepEqual(store.rows.get('cerave')?.entry, using);
});

test('a refused change stays in the queue with its message, and later changes wait behind it', async () => {
  const store = new FakeStore();
  let state = queueShelf(emptySync(), 'cerave', using);
  state = queueShelf(state, 'vanicream', owned);
  store.failNext = new SyncRejectedError('Invalid shelf status');
  const r = await runQueue(store, state);
  assert.equal(r.rejected.length, 1);
  assert.equal(r.rejected[0].message, 'Invalid shelf status');
  assert.equal(r.state.queue.length, 2, 'nothing is dropped, and the second change does not jump ahead');
  assert.equal(store.rows.has('vanicream'), false);
});

test('removing a product removes it on the database too', async () => {
  const store = new FakeStore();
  store.rows.set('cerave', { entry: using, version: 1 });
  let state: SyncState = { ...emptySync(), versions: { cerave: 1 } };
  state = queueRemove(state, 'cerave');
  const r = await runQueue(store, state);
  assert.equal(r.state.queue.length, 0);
  assert.equal(store.rows.has('cerave'), false);
});

test('a user-added product is added with its shelf row, and edits are refused if changed elsewhere', async () => {
  const store = new FakeStore();
  const p = mine('paint');
  let state = queueAdd(emptySync(), p, using);
  let r = await runQueue(store, state);
  assert.equal(r.state.queue.length, 0);
  assert.ok(store.products.has(p.id));
  assert.equal(store.rows.get(p.id)?.version, 1);

  // Edit on this device, but another device edits first.
  const base = r.state;
  const edited = { ...p, name: 'Edited here' };
  state = queueProductEdit(base, edited);
  const other = await store.updateProduct({ ...p, name: 'Edited elsewhere' }, store.products.get(p.id)!.updatedAt);
  assert.ok(other);
  r = await runQueue(store, state);
  assert.equal(r.rejected.length, 1, 'refused, not overwritten');
  assert.equal(store.products.get(p.id)?.product.name, 'Edited elsewhere');
});

test('deleting a user-added product takes its shelf row with it', async () => {
  const store = new FakeStore();
  const p = mine('gone');
  let r = await runQueue(store, queueAdd(emptySync(), p, later));
  r = await runQueue(store, queueDeleteProduct(r.state, p.id));
  assert.equal(r.state.queue.length, 0);
  assert.equal(store.products.has(p.id), false);
  assert.equal(store.rows.has(p.id), false);
});

test('first sign-in uploads what only this device has, pulls what only the database has, and asks about differences', () => {
  const local = {
    saved: ['only-here', 'both-same', 'both-different'],
    shelf: {
      'only-here': using,
      'both-same': owned,
      'both-different': later,
    } as Record<string, ShelfEntry>,
    custom: [],
  };
  const rows: ShelfRow[] = [
    { product_id: 'both-same', status: 'owned', routine: [], left_pct: null, watch_from: null, version: 3 },
    { product_id: 'both-different', status: 'using', routine: ['evening'], left_pct: null, watch_from: null, version: 2 },
    { product_id: 'only-there', status: 'owned', routine: [], left_pct: null, watch_from: null, version: 1 },
  ];
  const plan = planFirstSync(local, rows, []);
  assert.equal(plan.state.queue.length, 1, 'only-here is uploaded');
  assert.equal(plan.state.queue[0].productId, 'only-here');
  assert.equal(plan.state.versions['both-same'], 3, 'identical items adopt the database version');
  assert.equal(plan.conflicts.length, 1);
  assert.equal(plan.conflicts[0].productId, 'both-different');
  assert.deepEqual(plan.pullShelf.map((x) => x.productId), ['only-there']);
});

test('sameEntry ignores routine order and missing amounts', () => {
  assert.equal(sameEntry({ status: 'using', routine: ['morning', 'evening'] }, { status: 'using', routine: ['evening', 'morning'] }), true);
  assert.equal(sameEntry({ status: 'using', routine: [], left: 50 }, { status: 'using', routine: [] }), false);
  assert.equal(pendingCount(emptySync()), 0);
});

test('a product merged into an existing one is renamed in the queue', async () => {
  const store = new FakeStore();
  const p = mine('dup');
  // The database already has this product under another ID; the add comes back with that ID.
  store.addProduct = async () => ({ id: 'custom:existing-0001', updatedAt: 't0' });
  let state = queueAdd(emptySync(), p, using);
  // A later change to the same product, queued separately.
  state = { ...state, queue: [...state.queue, { id: 'later', kind: 'shelf', productId: p.id, entry: owned, version: null, at: 0 }] };
  const r = await runQueue(store, state);
  assert.deepEqual(r.remapped, [{ from: p.id, to: 'custom:existing-0001' }]);
  assert.equal(r.state.queue.length, 0);
  assert.deepEqual(store.rows.get('custom:existing-0001')?.entry, owned, 'the later change landed on the existing product');
});
