'use client';

// "Add a product": search the existing product list, pick one, then choose how you have it.
// Uses the same saved list and shelf state as every other shelf control. Nothing new is stored.

import { useEffect, useMemo, useState } from 'react';
import { Sheet } from './Sheet';
import { Thumb } from './ProductBits';
import { useProfile } from './ProfileProvider';
import { CHOICE_LABEL, ROUTINE_CHOICES, STATUS_LABEL, entryFor, withCollectionStatus, withRoutineChoice, withStatus, type RoutineChoice, type ShelfStatus } from '@/lib/shelf';
import { lowestPrice } from '@/lib/scoring';
import type { Product } from '@/lib/types';

const MAX_RESULTS = 12;
const STATUSES: ShelfStatus[] = ['owned', 'using', 'later'];

export function AddToShelfSheet({ open, onClose, products }: { open: boolean; onClose: () => void; products: Product[] }) {
  const { saved, shelf, setShelfEntry, toggleSaved } = useProfile();
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState<Product | null>(null);
  const [status, setStatus] = useState<ShelfStatus | null>(null);
  const [choice, setChoice] = useState<RoutineChoice | null>(null);

  // Start fresh each time the sheet opens.
  useEffect(() => {
    if (open) {
      setQuery('');
      setPicked(null);
      setStatus(null);
      setChoice(null);
    }
  }, [open]);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return products.filter((p) => `${p.brand} ${p.name} ${p.category}`.toLowerCase().includes(q)).slice(0, MAX_RESULTS);
  }, [products, query]);

  const add = () => {
    if (!picked || !status) return;
    const current = entryFor(shelf, picked.id);
    const next =
      status === 'using' && choice
        ? withRoutineChoice(current, choice)
        : status === 'using'
          ? withStatus(current, 'using')
          : withCollectionStatus(current, status);
    if (!saved.includes(picked.id)) toggleSaved(picked.id);
    setShelfEntry(picked.id, next);
    onClose();
  };

  return (
    <Sheet open={open} onClose={onClose} title={picked ? 'Add to your shelf' : 'Add a product'}>
      {!picked ? (
        <div className="flex flex-col gap-4">
          <label className="flex h-12 items-center rounded-md border border-line bg-white px-4">
            <span className="sr-only">Search products by brand, name or category</span>
            <input
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by brand, product or category"
              className="min-w-0 flex-1 bg-transparent text-base text-ink outline-none placeholder:text-muted"
            />
          </label>

          {query.trim() === '' && <p className="text-sm text-muted">Start typing to find a product in Glow Check.</p>}
          {query.trim() !== '' && results.length === 0 && <p className="text-sm text-muted">No products match “{query.trim()}”.</p>}

          <ul className="flex flex-col">
            {results.map((p) => {
              const onShelf = saved.includes(p.id);
              return (
                <li key={p.id} className="border-b border-line last:border-b-0">
                  <button type="button" onClick={() => setPicked(p)} className="flex w-full items-center gap-3 py-3 text-left">
                    <Thumb p={p} className="h-14 w-11 shrink-0 rounded" />
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="text-[13px] text-muted">{p.brand}</span>
                      <span className="text-[15px] font-semibold leading-snug">{p.name}</span>
                      <span className="text-[13px] text-muted">
                        ${lowestPrice(p).price.toFixed(2)}
                        {onShelf ? ' · already on your shelf' : ''}
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      ) : (
        <div className="flex flex-col gap-6">
          <button type="button" onClick={() => setPicked(null)} className="self-start text-sm font-semibold text-muted underline underline-offset-4">
            ← Back to results
          </button>

          <div className="flex items-center gap-3">
            <Thumb p={picked} className="h-16 w-12 shrink-0 rounded" />
            <div className="flex min-w-0 flex-col">
              <span className="text-[13px] text-muted">{picked.brand}</span>
              <span className="text-[16px] font-semibold leading-snug">{picked.name}</span>
            </div>
          </div>

          <fieldset className="flex flex-col gap-2.5">
            <legend className="mb-2 text-sm font-semibold">How do you have it?</legend>
            {STATUSES.map((s) => {
              const on = status === s;
              return (
                <button
                  key={s}
                  type="button"
                  aria-pressed={on}
                  onClick={() => {
                    setStatus(s);
                    if (s !== 'using') setChoice(null);
                  }}
                  className={`flex h-12 items-center justify-between rounded-md border px-4 text-left text-[15px] font-semibold ${on ? 'border-ink bg-ink text-white' : 'border-line bg-white text-ink hover:bg-soft'}`}
                >
                  {STATUS_LABEL[s]}
                  {on && <span aria-hidden>✓</span>}
                </button>
              );
            })}
          </fieldset>

          {status === 'using' && (
            <fieldset className="flex flex-col gap-2.5">
              <legend className="mb-2 text-sm font-semibold">When do you use it? (optional)</legend>
              <div className="grid grid-cols-3 gap-2">
                {ROUTINE_CHOICES.map((c) => {
                  const on = choice === c;
                  return (
                    <button
                      key={c}
                      type="button"
                      aria-pressed={on}
                      onClick={() => setChoice(on ? null : c)}
                      className={`min-h-11 rounded-md border px-2 text-[14px] font-semibold ${on ? 'border-ink bg-ink text-white' : 'border-line bg-white text-ink hover:bg-soft'}`}
                    >
                      {c === 'both' ? 'Both' : CHOICE_LABEL[c]}
                    </button>
                  );
                })}
              </div>
            </fieldset>
          )}

          <button type="button" onClick={add} disabled={!status} className="btn-primary w-full disabled:cursor-not-allowed disabled:opacity-40">
            Add to my shelf
          </button>
        </div>
      )}
    </Sheet>
  );
}
