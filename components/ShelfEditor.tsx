'use client';

// Edits one product on the Shelf: its shelf, its routine, how much is left (owned / using)
// and the price watch (wishlist). Used inside the sheet that opens when a product is tapped.
// The rules are the same as the product page's "Your shelf" section (lib/shelf.ts).

import Link from 'next/link';
import { useProfile } from './ProfileProvider';
import { lowestPrice } from '@/lib/scoring';
import type { Product } from '@/lib/types';
import {
  CHOICE_LABEL,
  LOW_AT,
  ROUTINE_CHOICES,
  STATUS_LABEL,
  choiceOf,
  entryFor,
  isLow,
  priceChange,
  withCollectionStatus,
  withLeft,
  withRoutineChoice,
  withWatch,
  type RoutineChoice,
  type ShelfStatus,
} from '@/lib/shelf';

const STATUSES: ShelfStatus[] = ['owned', 'using', 'later'];

export function ShelfEditor({ product, onDone }: { product: Product; onDone: () => void }) {
  const productId = product.id;
  const { shelf, setShelfEntry, toggleSaved, saved } = useProfile();
  const low = lowestPrice(product);
  const entry = entryFor(shelf, productId);
  const choice = choiceOf(entry);
  const isSaved = saved.includes(productId);

  const pickStatus = (s: ShelfStatus) => {
    if (!isSaved) toggleSaved(productId);
    setShelfEntry(productId, withCollectionStatus(entry, s));
  };

  const pickChoice = (c: RoutineChoice) => {
    if (!isSaved) toggleSaved(productId);
    setShelfEntry(productId, withRoutineChoice(entry, c));
  };

  const remove = () => {
    toggleSaved(productId); // also clears the shelf details
    onDone();
  };

  return (
    <div className="flex flex-col gap-6">
      <fieldset className="flex flex-col gap-2.5">
        <legend className="mb-2 text-sm font-semibold text-ink">How do you have it?</legend>
        {STATUSES.map((s) => {
          const on = isSaved && entry.status === s;
          return (
            <button
              key={s}
              type="button"
              aria-pressed={on}
              onClick={() => pickStatus(s)}
              className={`flex h-12 items-center justify-between rounded-md border px-4 text-left text-[15px] font-semibold ${on ? 'border-ink bg-ink text-white' : 'border-line bg-white text-ink hover:bg-soft'}`}
            >
              {STATUS_LABEL[s]}
              {on && <span aria-hidden>✓</span>}
            </button>
          );
        })}
      </fieldset>

      {isSaved && entry.status === 'using' && (
        <fieldset className="flex flex-col gap-2.5">
          <legend className="mb-2 text-sm font-semibold text-ink">When do you use it?</legend>
          <div className="grid grid-cols-3 gap-2">
            {ROUTINE_CHOICES.map((c) => {
              const on = choice === c;
              return (
                <button
                  key={c}
                  type="button"
                  aria-pressed={on}
                  onClick={() => pickChoice(c)}
                  className={`min-h-11 rounded-md border px-2 text-[14px] font-semibold ${on ? 'border-ink bg-ink text-white' : 'border-line bg-white text-ink hover:bg-soft'}`}
                >
                  {c === 'both' ? 'Both' : CHOICE_LABEL[c]}
                </button>
              );
            })}
          </div>
        </fieldset>
      )}

      {isSaved && entry.status !== 'later' && (
        <div className="flex flex-col gap-3">
          <div className="flex items-baseline justify-between">
            <label htmlFor={`left-${productId}`} className="text-sm font-semibold text-ink">
              How much is left?
            </label>
            <span className="text-sm font-semibold tabular-nums">{entry.left === undefined ? 'Not set' : `${entry.left}%`}</span>
          </div>
          <input
            id={`left-${productId}`}
            type="range"
            min={0}
            max={100}
            step={5}
            value={entry.left ?? 100}
            onChange={(e) => setShelfEntry(productId, withLeft(entry, Number(e.target.value)))}
            className="w-full accent-brand"
          />
          <p className={`rounded-md px-3 py-2.5 text-sm ${isLow(entry) ? 'bg-warn-tint text-ink' : 'bg-soft text-muted'}`}>
            {isLow(entry) ? (
              <>
                <strong className="text-warn">Running low.</strong> Lowest price right now: ${low.price.toFixed(2)} at{' '}
                <a href={low.url} target="_blank" rel="noopener noreferrer" className="font-semibold text-ink underline underline-offset-2">
                  {low.store}
                </a>
                .
              </>
            ) : (
              `Under ${LOW_AT}% it moves up as "Running low" on your shelf.`
            )}
          </p>
        </div>
      )}

      {isSaved && entry.status === 'later' && (
        <div className="flex flex-col gap-3">
          <p className="text-sm font-semibold text-ink">Price watch</p>
          {entry.watchFrom === undefined ? (
            <p className="text-sm text-muted">Lowest price right now: ${low.price.toFixed(2)} at {low.store}.</p>
          ) : (
            <WatchLine change={priceChange(entry, low.price)} from={entry.watchFrom} now={low.price} store={low.store} />
          )}
          <button
            type="button"
            aria-pressed={entry.watchFrom !== undefined}
            onClick={() => setShelfEntry(productId, withWatch(entry, entry.watchFrom === undefined ? low.price : null))}
            className={`${entry.watchFrom === undefined ? 'chip' : 'chip-on'} self-start`}
          >
            {entry.watchFrom === undefined ? 'Watch the price' : 'Watching · stop'}
          </button>
          <p className="text-xs text-muted">Prices change here when Glow Check updates its price data.</p>
        </div>
      )}

      <Link href={`/p/${productId}`} className="text-sm font-semibold text-ink underline underline-offset-4 hover:text-brand">
        See product page
      </Link>

      <div className="flex items-center justify-between gap-3 pt-2">
        <button type="button" onClick={remove} className="text-sm font-semibold text-muted underline underline-offset-4">
          Remove from shelf
        </button>
        <button type="button" onClick={onDone} className="btn-primary h-11 px-6">
          Done
        </button>
      </div>
    </div>
  );
}

function WatchLine({ change, from, now, store }: { change: number | null; from: number; now: number; store: string }) {
  if (change !== null && change < 0)
    return (
      <p className="rounded-md bg-good-tint px-3 py-2.5 text-sm">
        <strong className="text-good">Down ${Math.abs(change).toFixed(2)}</strong> since you started watching: now ${now.toFixed(2)} at {store}.
      </p>
    );
  if (change !== null && change > 0)
    return (
      <p className="rounded-md bg-soft px-3 py-2.5 text-sm text-muted">
        Up ${change.toFixed(2)} since you started watching (${from.toFixed(2)}). Now ${now.toFixed(2)} at {store}.
      </p>
    );
  return <p className="rounded-md bg-soft px-3 py-2.5 text-sm text-muted">Watching from ${from.toFixed(2)}. No change yet.</p>;
}
