'use client';

// Shows the Shelf's save status: saving, offline, refused changes, and conflicts that need a choice.
// Shows nothing when everything is saved (or when nobody is signed in).

import { useProfile } from './ProfileProvider';
import { describeEntry, type ShelfEntry } from '@/lib/shelf';
import type { Product } from '@/lib/types';
import type { Conflict } from '@/lib/shelfSync';

function nameOf(products: Product[], id: string): string {
  const p = products.find((x) => x.id === id);
  return p ? `${p.brand ? `${p.brand} ` : ''}${p.name}` : 'A product';
}

function describe(entry: ShelfEntry | null): string {
  return entry ? describeEntry(entry) : 'removed';
}

export function SyncStatus({ products }: { products: Product[] }) {
  const { user, sync, resolveConflict, discardRejected } = useProfile();
  if (!user) return null;

  if (sync.phase === 'saving') {
    return <p className="text-sm text-muted">Saving…</p>;
  }

  if (sync.phase === 'offline') {
    return (
      <p role="status" className="rounded-md bg-soft px-4 py-3 text-sm text-ink">
        You’re offline. {sync.pending} {sync.pending === 1 ? 'change is' : 'changes are'} kept here and will save when you’re back online.
      </p>
    );
  }

  if (sync.phase === 'rejected') {
    return (
      <div role="alert" className="flex flex-col gap-3 rounded-md bg-warn-tint px-4 py-3 text-sm">
        {sync.rejected.map((r) => (
          <div key={r.opId} className="flex flex-wrap items-center justify-between gap-3">
            <span>Couldn’t save a change: {r.message}</span>
            <button type="button" onClick={() => discardRejected(r.opId)} className="font-semibold text-warn underline underline-offset-4">
              Discard this change
            </button>
          </div>
        ))}
      </div>
    );
  }

  if (sync.phase === 'conflict') {
    return (
      <div role="alert" className="flex flex-col gap-4">
        {sync.conflicts.map((c: Conflict) => (
          <ConflictCard key={c.productId} conflict={c} name={nameOf(products, c.productId)} onChoose={(choice) => resolveConflict(c.productId, choice)} />
        ))}
      </div>
    );
  }

  return null;
}

function ConflictCard({ conflict, name, onChoose }: { conflict: Conflict; name: string; onChoose: (c: 'mine' | 'theirs') => void }) {
  const removedHere = conflict.mine === null;
  const removedElsewhere = conflict.theirs === null;
  return (
    <div className="flex flex-col gap-3 rounded-md border border-warn px-4 py-4">
      <p className="text-[15px] font-semibold">{name} changed on another device</p>
      <p className="text-sm text-muted">
        {removedElsewhere
          ? 'It was removed on another device, but you still have it here. Nothing has been deleted yet.'
          : removedHere
            ? 'It was removed here, but it has changed on another device.'
            : `Here: ${describe(conflict.mine)}. On the other device: ${describe(conflict.theirs)}.`}
      </p>
      <div className="flex flex-wrap gap-3">
        <button type="button" onClick={() => onChoose('mine')} className="btn-secondary">
          {removedElsewhere ? 'Keep it here' : removedHere ? 'Remove it here' : `Keep this device’s: ${describe(conflict.mine)}`}
        </button>
        <button type="button" onClick={() => onChoose('theirs')} className="btn-secondary">
          {removedElsewhere ? 'Remove it' : removedHere ? 'Keep the other device’s' : `Use the other device’s: ${describe(conflict.theirs)}`}
        </button>
      </div>
    </div>
  );
}
