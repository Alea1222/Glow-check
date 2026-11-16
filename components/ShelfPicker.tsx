'use client';

// "Add to Shelf" on a product page. It edits the same saved list and shelf
// details as the Shelf page, so nothing is stored twice.

import { useProfile } from './ProfileProvider';
import { ROUTINE_CHOICES, choiceOf, entryFor, withCollectionStatus, withRoutineChoice, type RoutineChoice, type ShelfStatus } from '@/lib/shelf';

const STATUS_OPTIONS: { value: ShelfStatus; label: string }[] = [
  { value: 'owned', label: 'Owned' },
  { value: 'using', label: 'Currently using' },
  { value: 'later', label: 'Wishlist' },
];

const CHOICE_LABEL: Record<RoutineChoice, string> = { morning: 'Morning', evening: 'Evening', both: 'Both' };

const STATE_TEXT: Record<ShelfStatus, string> = {
  owned: 'Owned',
  using: 'Currently using',
  later: 'Wishlist',
};

export function ShelfPicker({ productId }: { productId: string }) {
  const { saved, shelf, setShelfEntry, toggleSaved } = useProfile();
  const isSaved = saved.includes(productId);
  const entry = entryFor(shelf, productId);
  const choice = choiceOf(entry);

  // Choosing a shelf status also saves the product, if it isn't saved yet.
  const pick = (status: ShelfStatus) => {
    if (!isSaved) toggleSaved(productId);
    setShelfEntry(productId, withCollectionStatus(entry, status));
  };

  const pickRoutine = (c: RoutineChoice) => {
    if (!isSaved) toggleSaved(productId);
    setShelfEntry(productId, withRoutineChoice(entry, c));
  };

  const remove = () => toggleSaved(productId); // removing from saved also clears the shelf details

  return (
    <section aria-label="Your shelf" className="border-b border-line px-4 py-6 md:px-0">
      <div className="mb-3 flex items-baseline justify-between">
        <h2 className="h2">Your shelf</h2>
        {isSaved ? (
          <button type="button" onClick={remove} className="text-sm font-semibold text-muted underline">
            Remove
          </button>
        ) : null}
      </div>

      <p className="mb-3 text-sm text-muted">
        {isSaved ? `On your shelf · ${STATE_TEXT[entry.status]}${choice && entry.status === 'using' ? ` · ${CHOICE_LABEL[choice]}` : ''}` : 'Not on your shelf yet.'}
      </p>

      <div role="group" aria-label="Add to shelf" className="grid grid-cols-3 gap-2">
        {STATUS_OPTIONS.map((o) => {
          const on = isSaved && entry.status === o.value;
          return (
            <button key={o.value} type="button" aria-pressed={on} onClick={() => pick(o.value)} className={`${on ? 'chip-on' : 'chip'} min-h-11 px-2 text-center leading-tight`}>
              {o.label}
            </button>
          );
        })}
      </div>

      {isSaved && entry.status === 'using' && (
        <div role="group" aria-label="When do you use it?" className="mt-3 flex flex-col gap-2">
          <span className="text-sm font-semibold">When do you use it?</span>
          <div className="grid grid-cols-3 gap-2">
            {ROUTINE_CHOICES.map((c) => {
              const on = choice === c;
              return (
                <button key={c} type="button" aria-pressed={on} onClick={() => pickRoutine(c)} className={`${on ? 'chip-on' : 'chip'} min-h-11`}>
                  {CHOICE_LABEL[c]}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
