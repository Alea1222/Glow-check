// Runs the Shelf sync queue for the signed-in user (rules in lib/shelfSync.ts).
// Not React code: components/ProfileProvider.tsx creates one controller per sign-in and
// hands it the changes the user makes. The controller reports status back through callbacks.

import type { Product } from '@/lib/types';
import { DEFAULT_ENTRY, type ShelfEntry } from '@/lib/shelf';
import {
  SyncNetworkError,
  emptySync,
  pendingCount,
  queueAdd,
  queueDeleteProduct,
  queueProductEdit,
  queueRemove,
  queueShelf,
  resolveKeepMine,
  resolveUseTheirs,
  runQueue,
  type Conflict,
  type ShelfStore,
  type SyncState,
} from '@/lib/shelfSync';

export type SyncPhase = 'idle' | 'saving' | 'offline' | 'conflict' | 'rejected';

export type SyncView = {
  phase: SyncPhase;
  /** Changes not yet confirmed by the database. */
  pending: number;
  conflicts: Conflict[];
  rejected: { opId: string; message: string }[];
};

export type ControllerOptions = {
  store: ShelfStore;
  initial: SyncState;
  /** Save the queue (per user, in this browser) whenever it changes. */
  save(state: SyncState): void;
  /** The database's version of a product won a conflict: show it on this device. */
  adopt(productId: string, entry: ShelfEntry | null): void;
  /** Status changed. */
  report(view: SyncView): void;
  /** A product was merged into an existing one: rename it on this device (from -> to). */
  remap(from: string, to: string): void;
};

export class ShelfSyncController {
  private state: SyncState;
  private conflicts: Conflict[] = [];
  private rejected: { opId: string; message: string }[] = [];
  private offline = false;
  private running: Promise<void> | null = null;
  private again = false;
  private readonly opts: ControllerOptions;

  constructor(opts: ControllerOptions) {
    this.opts = opts;
    this.state = opts.initial ?? emptySync();
  }

  /** The queue as it is now (for saving). */
  snapshot(): SyncState {
    return this.state;
  }

  pending(): number {
    return pendingCount(this.state);
  }

  /** Conflicts found at sign-in are added here so the user can choose. */
  addConflicts(list: Conflict[]) {
    this.conflicts = [...this.conflicts, ...list.filter((c) => !this.conflicts.some((x) => x.productId === c.productId))];
    this.emit();
  }

  /** Replace the queue after the first-sync plan (uploads only). */
  seed(state: SyncState) {
    this.state = { ...state, queue: [...this.state.queue, ...state.queue], versions: { ...state.versions, ...this.state.versions }, productBase: { ...state.productBase, ...this.state.productBase } };
    this.persist();
  }

  enqueueShelf(productId: string, entry: ShelfEntry) {
    this.state = queueShelf(this.state, productId, entry);
    this.changed();
  }

  enqueueRemove(productId: string) {
    this.state = queueRemove(this.state, productId);
    this.changed();
  }

  enqueueAdd(product: Product) {
    this.state = queueAdd(this.state, product, DEFAULT_ENTRY);
    this.changed();
  }

  enqueueProductEdit(product: Product) {
    this.state = queueProductEdit(this.state, product);
    this.changed();
  }

  enqueueDeleteProduct(productId: string) {
    this.state = queueDeleteProduct(this.state, productId);
    this.changed();
  }

  /** The user chose which version to keep for a conflicted product. */
  resolve(productId: string, choice: 'mine' | 'theirs', mine: ShelfEntry | null) {
    const conflict = this.conflicts.find((c) => c.productId === productId);
    if (!conflict) return;
    this.conflicts = this.conflicts.filter((c) => c.productId !== productId);
    if (choice === 'mine') {
      const queued = this.state.queue.some((op) => op.productId === productId);
      if (queued) {
        // A change is waiting for this product: send it again, based on the database's current version.
        this.state = resolveKeepMine(this.state, conflict);
      } else if (mine) {
        // Found at sign-in, nothing waiting yet: adopt the database version as the base, then queue this device's value.
        const versions = { ...this.state.versions };
        if (conflict.theirsVersion !== null) versions[productId] = conflict.theirsVersion;
        this.state = queueShelf({ ...this.state, versions }, productId, mine);
      }
    } else {
      this.state = resolveUseTheirs(this.state, conflict);
      this.opts.adopt(productId, conflict.theirs);
    }
    this.changed();
  }

  /** Drop a change the database refused, so the rest of the queue can go on. */
  discardRejected(opId: string) {
    this.state = { ...this.state, queue: this.state.queue.filter((op) => op.id !== opId) };
    this.rejected = this.rejected.filter((r) => r.opId !== opId);
    this.changed();
  }

  /** Throw away every change not yet sent (the user chose to). */
  discardAll() {
    this.state = { ...this.state, queue: [] };
    this.rejected = [];
    this.conflicts = [];
    this.changed();
  }

  /** Send what's pending. Runs one pass at a time; a request made during a pass runs again afterwards. */
  flush(): Promise<void> {
    if (this.running) {
      this.again = true;
      return this.running;
    }
    this.running = (async () => {
      do {
        this.again = false;
        if (this.conflicts.length > 0 || this.state.queue.length === 0) break;
        this.opts.report(this.view('saving'));
        try {
          const result = await runQueue(this.opts.store, this.state);
          this.state = result.state;
          this.offline = result.offline;
          for (const a of result.adopted) this.opts.adopt(a.productId, a.entry);
          for (const r of result.remapped) this.opts.remap(r.from, r.to);
          this.rejected = result.rejected;
          if (result.conflict) this.conflicts = [...this.conflicts, result.conflict];
        } catch (err) {
          // Anything unexpected: keep the queue and say so. Nothing is dropped.
          this.offline = err instanceof SyncNetworkError;
          this.rejected = [{ opId: 'unexpected', message: err instanceof Error ? err.message : 'Could not save' }];
          break;
        }
        this.persist();
      } while (this.again);
    })().finally(() => {
      this.running = null;
      this.emit();
    });
    return this.running;
  }

  private changed() {
    this.persist();
    this.emit();
    void this.flush();
  }

  private persist() {
    this.opts.save(this.state);
  }

  private view(phase?: SyncPhase): SyncView {
    let p: SyncPhase = phase ?? 'idle';
    if (!phase) {
      if (this.conflicts.length > 0) p = 'conflict';
      else if (this.rejected.length > 0) p = 'rejected';
      else if (this.offline && this.state.queue.length > 0) p = 'offline';
      else if (this.state.queue.length > 0) p = 'saving';
    }
    return { phase: p, pending: pendingCount(this.state), conflicts: this.conflicts, rejected: this.rejected };
  }

  private emit() {
    this.opts.report(this.view());
  }
}
