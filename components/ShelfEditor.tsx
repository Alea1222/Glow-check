'use client';

// Edits one product's shelf status and routine. Used inside the Edit sheet on the Shelf.
// The rules are the same as the product page's "Your shelf" section (lib/shelf.ts).

import { useProfile } from './ProfileProvider';
import {
  CHOICE_LABEL,
  ROUTINE_CHOICES,
  STATUS_LABEL,
  choiceOf,
  entryFor,
  withCollectionStatus,
  withRoutineChoice,
  type RoutineChoice,
  type ShelfStatus,
} from '@/lib/shelf';

const STATUSES: ShelfStatus[] = ['owned', 'using', 'later'];

export function ShelfEditor({ productId, onDone }: { productId: string; onDone: () => void }) {
  const { shelf, setShelfEntry, toggleSaved, saved } = useProfile();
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
