// Stage 2: keeps the Shelf in step with Supabase, without losing or overwriting anything silently.
//
// How it works (all in this file, with the database calls behind a small "store" interface so
// the logic can be tested without a database — see lib/shelfStore.ts for the Supabase version):
// - Every change made on the Shelf is first saved in this browser as an "operation" in a queue.
// - The queue is sent one operation at a time, in order. Nothing later goes out until earlier
//   operations are confirmed, so an older change can't land after a newer one.
// - Each shelf row has a version number. An update says which version it was based on.
//   If the database has moved on, the update is refused and the product becomes a CONFLICT:
//   the user chooses which version to keep. Nothing newer is overwritten without that choice.
// - Retrying is safe: a change that already went through is recognised (the same value is
//   already there, or the row is already gone) and is simply treated as done.
// - If the network fails, the queue stays exactly as it was, and is sent again later.

import type { Product } from '@/lib/types';
import { DEFAULT_ENTRY, type Routine, type Shelf, type ShelfEntry, type ShelfStatus } from '@/lib/shelf';

/** One shelf row as the database stores it (saved_products, Stage 2 columns). */
export type ShelfRow = {
  product_id: string;
  status: ShelfStatus;
  routine: Routine[];
  left_pct: number | null;
  watch_from: number | null;
  version: number;
};

/** A user-added product as the database stores it (products, owner rows). */
export type RemoteProduct = {
  id: string;
  brand: string;
  name: string;
  category: string;
  size: string | null;
  ingredients: string[] | null;
  updated_at: string;
};

/** Thrown by a store when the network is down. The queue is kept and sent later. */
export class SyncNetworkError extends Error {}

/** Thrown by a store when the database refuses a change for a reason other than a conflict. */
export class SyncRejectedError extends Error {}

// ---------- row <-> app data ----------

export function rowToEntry(row: ShelfRow): ShelfEntry {
  const entry: ShelfEntry = { status: row.status, routine: [...row.routine] };
  if (row.left_pct !== null) entry.left = row.left_pct;
  if (row.watch_from !== null) entry.watchFrom = row.watch_from;
  return entry;
}

export function entryToRow(entry: ShelfEntry) {
  return {
    status: entry.status,
    routine: entry.routine,
    left_pct: entry.left ?? null,
    watch_from: entry.watchFrom ?? null,
  };
}

/** Same shelf details? Routine order and missing values are ignored. */
export function sameEntry(a: ShelfEntry | null, b: ShelfEntry | null): boolean {
  if (!a || !b) return a === b;
  const ra = [...a.routine].sort().join(',');
  const rb = [...b.routine].sort().join(',');
  return a.status === b.status && ra === rb && (a.left ?? null) === (b.left ?? null) && (a.watchFrom ?? null) === (b.watchFrom ?? null);
}

// ---------- the queue ----------

type Base = { version: number | null };

export type SyncOp =
  | ({ id: string; kind: 'shelf'; productId: string; entry: ShelfEntry; at: number } & Base)
  | ({ id: string; kind: 'remove'; productId: string; at: number } & Base)
  | { id: string; kind: 'add'; productId: string; product: Product; entry: ShelfEntry; at: number }
  | { id: string; kind: 'product'; productId: string; product: Product; baseUpdatedAt: string | null; at: number }
  | { id: string; kind: 'deleteProduct'; productId: string; at: number };

export type SyncState = {
  queue: SyncOp[];
  /** The version of each shelf row the app last saw from the database. */
  versions: Record<string, number>;
  /** For user-added products: the last updated_at the app saw. Used to refuse edits made on another device. */
  productBase: Record<string, string>;
};

export type Conflict = {
  productId: string;
  /** What the user changed on this device. */
  mine: ShelfEntry | null;
  /** What the database has now. Null if the product was removed on another device. */
  theirs: ShelfEntry | null;
  theirsVersion: number | null;
  /** The kind of operation that was refused. */
  kind: SyncOp['kind'];
};

export const emptySync = (): SyncState => ({ queue: [], versions: {}, productBase: {} });

let counter = 0;
const newOpId = () => `${Date.now().toString(36)}-${(counter++).toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

/** Queue a shelf change. Several changes to the same product are merged into one, keeping the first base version. */
export function queueShelf(state: SyncState, productId: string, entry: ShelfEntry, at = Date.now()): SyncState {
  const idx = state.queue.findIndex((op) => op.productId === productId && (op.kind === 'shelf' || op.kind === 'add'));
  if (idx >= 0) {
    const existing = state.queue[idx];
    if (existing.kind === 'shelf') {
      const queue = [...state.queue];
      queue[idx] = { ...existing, entry };
      return { ...state, queue };
    }
    if (existing.kind === 'add') {
      const queue = [...state.queue];
      queue[idx] = { ...existing, entry };
      return { ...state, queue };
    }
  }
  const base = state.versions[productId] ?? null;
  return { ...state, queue: [...state.queue, { id: newOpId(), kind: 'shelf', productId, entry, version: base, at }] };
}

export function queueRemove(state: SyncState, productId: string, at = Date.now()): SyncState {
  // Removing cancels any unsent change to this product, but the database still needs the removal.
  const queue = state.queue.filter((op) => op.productId !== productId || op.kind === 'deleteProduct');
  const base = state.versions[productId] ?? null;
  return { ...state, queue: [...queue, { id: newOpId(), kind: 'remove', productId, version: base, at }] };
}

export function queueAdd(state: SyncState, product: Product, entry: ShelfEntry, at = Date.now()): SyncState {
  return { ...state, queue: [...state.queue, { id: newOpId(), kind: 'add', productId: product.id, product, entry, at }] };
}

export function queueProductEdit(state: SyncState, product: Product, at = Date.now()): SyncState {
  const baseUpdatedAt = state.productBase[product.id] ?? null;
  return { ...state, queue: [...state.queue, { id: newOpId(), kind: 'product', productId: product.id, product, baseUpdatedAt, at }] };
}

export function queueDeleteProduct(state: SyncState, productId: string, at = Date.now()): SyncState {
  const queue = state.queue.filter((op) => op.productId !== productId);
  return { ...state, queue: [...queue, { id: newOpId(), kind: 'deleteProduct', productId, at }] };
}

/** The number of changes not yet saved. Used to stop sign-out from losing them. */
export const pendingCount = (state: SyncState) => state.queue.length;

// ---------- first sync (after signing in) ----------

export type LocalSnapshot = { saved: string[]; shelf: Shelf; custom: Product[] };

export type FirstSyncPlan = {
  /** Changes to send up: items only on this device. */
  state: SyncState;
  /** Last-seen update times for the user-added products that were pulled. */
  productBase: Record<string, string>;
  /** Items only in the database: to add to this device. */
  pullShelf: { productId: string; entry: ShelfEntry; version: number }[];
  pullProducts: Product[];
  /** Items that differ on the two sides: the user must choose. Nothing is sent for them until they do. */
  conflicts: Conflict[];
};

/** Compares this device with the database the first time a user signs in. Nothing is overwritten here. */
export function planFirstSync(
  local: LocalSnapshot,
  remoteRows: ShelfRow[],
  remoteProducts: { product: Product; updatedAt: string }[],
  known: Record<string, number> = {},
): FirstSyncPlan {
  let state = emptySync();
  const conflicts: Conflict[] = [];
  const productBase: Record<string, string> = {};
  const pullShelf: FirstSyncPlan['pullShelf'] = [];
  const remoteById = new Map(remoteRows.map((r) => [r.product_id, r]));
  const localCustom = new Map(local.custom.map((p) => [p.id, p]));

  for (const id of local.saved) {
    const mine = local.shelf[id] ?? DEFAULT_ENTRY;
    const row = remoteById.get(id);
    if (!row) {
      // We had this product before, but the database no longer has it: it was removed on another device.
      // Ask rather than quietly bringing it back.
      if (known[id] !== undefined) {
        conflicts.push({ productId: id, mine, theirs: null, theirsVersion: null, kind: 'shelf' });
        continue;
      }
      // Only on this device: upload it. A user-added product goes up as an add, a catalogue product as a shelf row.
      const custom = localCustom.get(id);
      state = custom ? queueAdd(state, custom, mine) : queueShelf(state, id, mine);
      continue;
    }
    const theirs = rowToEntry(row);
    if (sameEntry(mine, theirs)) {
      state.versions[id] = row.version;
    } else {
      conflicts.push({ productId: id, mine, theirs, theirsVersion: row.version, kind: 'shelf' });
    }
  }

  for (const row of remoteRows) {
    if (local.saved.includes(row.product_id)) continue;
    pullShelf.push({ productId: row.product_id, entry: rowToEntry(row), version: row.version });
    state.versions[row.product_id] = row.version;
  }

  const pullProducts: Product[] = [];
  for (const r of remoteProducts) {
    if (localCustom.has(r.product.id)) continue;
    pullProducts.push(r.product);
    productBase[r.product.id] = r.updatedAt;
  }
  return { state: { ...state, productBase }, productBase, pullShelf, pullProducts, conflicts };
}

// ---------- the store the queue runs against ----------

export type ShelfStore = {
  /** The current row for a product, or null. */
  getShelfRow(productId: string): Promise<ShelfRow | null>;
  /** Update only if the database is still at `version`. Returns the new version, or null if refused. */
  updateShelfRow(productId: string, entry: ShelfEntry, version: number): Promise<number | null>;
  /** Insert a new row. Returns its version, or null if a row already exists. */
  insertShelfRow(productId: string, entry: ShelfEntry): Promise<number | null>;
  /** Delete only if still at `version`. True if deleted (or already gone). */
  deleteShelfRow(productId: string, version: number): Promise<boolean>;
  /** Add a user-added product and its shelf row in one step. Returns the id to use and the product's updated_at. */
  addProduct(product: Product, entry: ShelfEntry): Promise<{ id: string; updatedAt: string | null }>;
  /** Save edits to a user-added product, only if nobody changed it since `baseUpdatedAt`. Returns the new updated_at, or null if refused. */
  updateProduct(product: Product, baseUpdatedAt: string | null): Promise<string | null>;
  /** Delete a user-added product (its shelf row goes with it). */
  deleteProduct(productId: string): Promise<void>;
};

export type RunResult = {
  state: SyncState;
  /** Operations applied in this run. */
  applied: number;
  /** A conflict stopped the queue. The user has to choose before anything else is sent. */
  conflict: Conflict | null;
  /** Operations the database refused for a reason other than a conflict. Kept, with the message. */
  rejected: { opId: string; message: string }[];
  /** True when the network was down; the queue is kept as it was. */
  offline: boolean;
  /** Shelf values the database has that this device should adopt (e.g. a version confirmed by a retry). */
  adopted: { productId: string; entry: ShelfEntry | null; version: number | null }[];
  /** A product was merged into one that already existed, so its ID changed. Rename it on this device. */
  remapped: { from: string; to: string }[];
};

/**
 * Sends the queue, one operation at a time. Stops at the first conflict or network error.
 * Safe to call again at any time: finished operations are removed, unfinished ones stay.
 */
export async function runQueue(store: ShelfStore, state: SyncState): Promise<RunResult> {
  let versions = { ...state.versions };
  const productBase = { ...state.productBase };
  const queue = [...state.queue];
  const rejected: RunResult['rejected'] = [];
  const adopted: RunResult['adopted'] = [];
  const remapped: RunResult['remapped'] = [];
  let applied = 0;

  const done = (remaining: SyncOp[], conflict: Conflict | null, offline: boolean): RunResult => ({
    state: { queue: remaining, versions, productBase },
    applied,
    conflict,
    rejected,
    offline,
    adopted,
    remapped,
  });

  while (queue.length > 0) {
    const op = queue[0];
    try {
      if (op.kind === 'shelf') {
        const outcome = await sendShelf(store, op);
        if (outcome.kind === 'conflict') return done(queue, outcome.conflict, false);
        if (outcome.kind === 'adopted') adopted.push(outcome.adopted);
        if (outcome.version !== null) versions[op.productId] = outcome.version;
      } else if (op.kind === 'remove') {
        const outcome = await sendRemove(store, op);
        if (outcome.kind === 'conflict') return done(queue, outcome.conflict, false);
        delete versions[op.productId];
      } else if (op.kind === 'add') {
        const added = await store.addProduct(op.product, op.entry);
        if (added.id !== op.productId) {
          // The database merged this into a product that already existed. Later changes must use that ID.
          remapped.push({ from: op.productId, to: added.id });
          for (let i = 1; i < queue.length; i++) {
            if (queue[i].productId === op.productId) queue[i] = { ...queue[i], productId: added.id } as SyncOp;
          }
          if (versions[op.productId] !== undefined) delete versions[op.productId];
        }
        const row = await store.getShelfRow(added.id);
        if (row) versions[added.id] = row.version;
        if (added.updatedAt !== null) productBase[added.id] = added.updatedAt;
      } else if (op.kind === 'product') {
        const newAt = await store.updateProduct(op.product, op.baseUpdatedAt);
        if (newAt !== null) {
          productBase[op.productId] = newAt;
        } else {
          // Changed on another device since it was opened. Kept, not sent: the user must reopen it and save again.
          rejected.push({ opId: op.id, message: 'This product was changed on another device. Reopen it and save again.' });
          return done(queue, null, false);
        }
      } else if (op.kind === 'deleteProduct') {
        await store.deleteProduct(op.productId);
        delete versions[op.productId];
        delete productBase[op.productId];
      }
      queue.shift();
      applied += 1;
    } catch (err) {
      if (err instanceof SyncNetworkError) return done(queue, null, true);
      const message = err instanceof Error ? err.message : 'Could not save';
      // Keep the operation and stop, so a later change to the same product can't jump ahead of it.
      rejected.push({ opId: op.id, message });
      return done(queue, null, false);
    }
  }
  return done(queue, null, false);
}

type ShelfOutcome = { kind: 'ok'; version: number | null } | { kind: 'adopted'; version: number | null; adopted: RunResult['adopted'][number] } | { kind: 'conflict'; conflict: Conflict };

async function sendShelf(store: ShelfStore, op: Extract<SyncOp, { kind: 'shelf' }>): Promise<ShelfOutcome> {
  const base = op.version;
  if (base === null) {
    // The app has never seen this row. Insert it, but never on top of a row we didn't know about.
    const inserted = await store.insertShelfRow(op.productId, op.entry);
    if (inserted !== null) return { kind: 'ok', version: inserted };
    const row = await store.getShelfRow(op.productId);
    if (row && sameEntry(rowToEntry(row), op.entry)) return { kind: 'adopted', version: row.version, adopted: { productId: op.productId, entry: rowToEntry(row), version: row.version } };
    return { kind: 'conflict', conflict: { productId: op.productId, mine: op.entry, theirs: row ? rowToEntry(row) : null, theirsVersion: row?.version ?? null, kind: 'shelf' } };
  }
  const updated = await store.updateShelfRow(op.productId, op.entry, base);
  if (updated !== null) return { kind: 'ok', version: updated };
  // Refused: check whether it already went through (a retry), or someone else changed it.
  const row = await store.getShelfRow(op.productId);
  if (row === null) return { kind: 'conflict', conflict: { productId: op.productId, mine: op.entry, theirs: null, theirsVersion: null, kind: 'shelf' } };
  if (sameEntry(rowToEntry(row), op.entry)) return { kind: 'adopted', version: row.version, adopted: { productId: op.productId, entry: rowToEntry(row), version: row.version } };
  return { kind: 'conflict', conflict: { productId: op.productId, mine: op.entry, theirs: rowToEntry(row), theirsVersion: row.version, kind: 'shelf' } };
}

async function sendRemove(store: ShelfStore, op: Extract<SyncOp, { kind: 'remove' }>): Promise<{ kind: 'ok' } | { kind: 'conflict'; conflict: Conflict }> {
  const base = op.version;
  if (base === null) return { kind: 'ok' };
  if (await store.deleteShelfRow(op.productId, base)) return { kind: 'ok' };
  const row = await store.getShelfRow(op.productId);
  if (row === null) return { kind: 'ok' }; // already gone
  return { kind: 'conflict', conflict: { productId: op.productId, mine: null, theirs: rowToEntry(row), theirsVersion: row.version, kind: 'remove' } };
}

// ---------- resolving a conflict (the user's choice) ----------

/** Keep this device's version: send it again, based on the database's current version. */
export function resolveKeepMine(state: SyncState, conflict: Conflict): SyncState {
  const queue = state.queue.map((op): SyncOp => {
    if (op.productId !== conflict.productId) return op;
    if (op.kind === 'shelf' || op.kind === 'remove') return { ...op, version: conflict.theirsVersion };
    return op;
  });
  const versions = { ...state.versions };
  if (conflict.theirsVersion !== null) versions[conflict.productId] = conflict.theirsVersion;
  return { ...state, queue, versions };
}

/** Use the database's version: drop this device's pending change and adopt theirs. */
export function resolveUseTheirs(state: SyncState, conflict: Conflict): SyncState {
  const queue = state.queue.filter((op) => op.productId !== conflict.productId);
  const versions = { ...state.versions };
  if (conflict.theirsVersion !== null) versions[conflict.productId] = conflict.theirsVersion;
  else delete versions[conflict.productId];
  return { ...state, queue, versions };
}
