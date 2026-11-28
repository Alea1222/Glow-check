// Tests for the sync controller (lib/shelfController.ts) against the in-memory database rules.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ShelfSyncController, type SyncView } from '../lib/shelfController';
import { emptySync, SyncNetworkError, type ShelfRow, type ShelfStore, type SyncState } from '../lib/shelfSync';
import type { ShelfEntry } from '../lib/shelf';
import type { Product } from '../lib/types';

class MemoryStore implements ShelfStore {
  rows = new Map<string, { entry: ShelfEntry; version: number }>();
  down = false;
  private check() {
    if (this.down) throw new SyncNetworkError('offline');
  }
  async getShelfRow(id: string): Promise<ShelfRow | null> {
    this.check();
    const r = this.rows.get(id);
    return r ? { product_id: id, status: r.entry.status, routine: r.entry.routine, left_pct: r.entry.left ?? null, watch_from: r.entry.watchFrom ?? null, version: r.version } : null;
  }
  async updateShelfRow(id: string, entry: ShelfEntry, version: number) {
    this.check();
    const r = this.rows.get(id);
    if (!r || r.version !== version) return null;
    this.rows.set(id, { entry, version: version + 1 });
    return version + 1;
  }
  async insertShelfRow(id: string, entry: ShelfEntry) {
    this.check();
    if (this.rows.has(id)) return null;
    this.rows.set(id, { entry, version: 1 });
    return 1;
  }
  async deleteShelfRow(id: string, version: number) {
    this.check();
    if (this.rows.get(id)?.version !== version) return false;
    this.rows.delete(id);
    return true;
  }
  async addProduct(product: Product, entry: ShelfEntry) {
    this.check();
    if (!this.rows.has(product.id)) this.rows.set(product.id, { entry, version: 1 });
    return { id: product.id, updatedAt: 'a' };
  }
  async updateProduct() {
    this.check();
    return 'b';
  }
  async deleteProduct() {
    this.check();
  }
}

function setup(store: MemoryStore, initial: SyncState = emptySync()) {
  const saves: SyncState[] = [];
  const views: SyncView[] = [];
  const adopted: { id: string; entry: ShelfEntry | null }[] = [];
  const c = new ShelfSyncController({
    store,
    initial,
    save: (s) => saves.push(s),
    adopt: (id, entry) => adopted.push({ id, entry }),
    report: (v) => views.push(v),
    remap: () => {},
  });
  return { c, saves, views, adopted };
}

const using: ShelfEntry = { status: 'using', routine: ['evening'], left: 40 };
const owned: ShelfEntry = { status: 'owned', routine: [] };

test('a change is saved to the database, and the queue is saved after it', async () => {
  const store = new MemoryStore();
  const { c, saves } = setup(store);
  c.enqueueShelf('cerave', using);
  await c.flush();
  assert.equal(c.pending(), 0);
  assert.deepEqual(store.rows.get('cerave')?.entry, using);
  assert.ok(saves.length > 0, 'the queue is saved as it changes');
});

test('when the network is down, changes wait and the status says offline', async () => {
  const store = new MemoryStore();
  store.down = true;
  const { c, views } = setup(store);
  c.enqueueShelf('cerave', using);
  await c.flush();
  assert.equal(c.pending(), 1);
  assert.equal(views[views.length - 1].phase, 'offline');
  store.down = false;
  await c.flush();
  assert.equal(c.pending(), 0);
  assert.deepEqual(store.rows.get('cerave')?.entry, using);
});

test('a conflict stops the queue and waits for the user’s choice', async () => {
  const store = new MemoryStore();
  store.rows.set('cerave', { entry: owned, version: 1 });
  const { c } = setup(store, { ...emptySync(), versions: { cerave: 1 } });
  // The change is made while offline; meanwhile another device changes the product.
  store.down = true;
  c.enqueueShelf('cerave', using);
  store.down = false;
  store.rows.set('cerave', { entry: { status: 'later', routine: [] }, version: 2 });
  await c.flush();
  const view = (c as unknown as { view(p?: string): SyncView }).view();
  assert.equal(view.phase, 'conflict');
  assert.equal(view.conflicts.length, 1);
  assert.equal(c.pending(), 1, 'the change is kept');

  c.resolve('cerave', 'mine', using);
  await c.flush();
  assert.equal(c.pending(), 0);
  assert.deepEqual(store.rows.get('cerave')?.entry, using);
});

test('choosing the other device’s version adopts it and drops this device’s change', async () => {
  const store = new MemoryStore();
  store.rows.set('cerave', { entry: owned, version: 1 });
  const { c, adopted } = setup(store, { ...emptySync(), versions: { cerave: 1 } });
  store.down = true;
  c.enqueueShelf('cerave', using);
  store.down = false;
  store.rows.set('cerave', { entry: owned, version: 2 });
  await c.flush();
  c.resolve('cerave', 'theirs', using);
  assert.equal(c.pending(), 0);
  assert.deepEqual(adopted.at(-1), { id: 'cerave', entry: owned });
  assert.deepEqual(store.rows.get('cerave')?.entry, owned, 'nothing was overwritten');
});

test('a refused change stays visible until the user discards it', async () => {
  const store = new MemoryStore();
  const { c, views } = setup(store);
  const badStore = store as unknown as ShelfStore;
  void badStore;
  // A refusal the database would give for an invalid status: simulate by overriding insert.
  store.insertShelfRow = async () => {
    throw new Error('Invalid shelf status');
  };
  c.enqueueShelf('cerave', using);
  await c.flush();
  assert.equal(views[views.length - 1].phase, 'rejected');
  const id = views[views.length - 1].rejected[0].opId;
  c.discardRejected(id);
  assert.equal(c.pending(), 0);
});

test('discarding everything empties the queue', async () => {
  const store = new MemoryStore();
  store.down = true;
  const { c } = setup(store);
  c.enqueueShelf('a', using);
  c.enqueueShelf('b', owned);
  assert.equal(c.pending(), 2);
  c.discardAll();
  assert.equal(c.pending(), 0);
});
