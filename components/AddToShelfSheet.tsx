'use client';

// "Add a product": search Glow Check and the products you've added yourself. If it isn't there,
// enter it by hand. Then choose how you have it and whether it's in a routine.
// Products you enter are saved only in this browser (see components/ProfileProvider.tsx).

import { useEffect, useMemo, useState } from 'react';
import { OBF_ATTRIBUTION, type ObfSuggestion } from '@/lib/obf';
import { Sheet } from './Sheet';
import { Thumb } from './ProductBits';
import { ProductForm } from './ProductForm';
import { useProfile } from './ProfileProvider';
import { CHOICE_LABEL, ROUTINE_CHOICES, STATUS_LABEL, entryFor, withCollectionStatus, withRoutineChoice, withStatus, type RoutineChoice, type ShelfStatus } from '@/lib/shelf';
import { lowestPrice } from '@/lib/scoring';
import { findDuplicates, hasPrice, isCustomProduct, makeCustomProduct, type CustomInput } from '@/lib/custom';
import type { Product } from '@/lib/types';

const MAX_RESULTS = 12;
const STATUSES: ShelfStatus[] = ['owned', 'using', 'later'];

type Mode = 'search' | 'form' | 'duplicates' | 'choose';

export function AddToShelfSheet({ open, onClose, products }: { open: boolean; onClose: () => void; products: Product[] }) {
  const { saved, shelf, custom, addCustom, setShelfEntry, toggleSaved } = useProfile();
  const [mode, setMode] = useState<Mode>('search');
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState<Product | null>(null);
  const [draft, setDraft] = useState<CustomInput | null>(null);
  const [duplicates, setDuplicates] = useState<Product[]>([]);
  const [status, setStatus] = useState<ShelfStatus | null>(null);
  const [choice, setChoice] = useState<RoutineChoice | null>(null);
  const [remote, setRemote] = useState<ObfSuggestion[]>([]);
  const [remoteState, setRemoteState] = useState<'idle' | 'loading' | 'unavailable' | 'done'>('idle');

  // Suggestions from Open Beauty Facts as the user types (after a short pause, at least 3 letters).
  useEffect(() => {
    const q = query.trim();
    if (!open || q.length < 3) {
      setRemote([]);
      setRemoteState('idle');
      return;
    }
    const ctrl = new AbortController();
    setRemoteState('loading');
    const t = setTimeout(async () => {
      try {
        const res = await fetch(`/api/products/search?q=${encodeURIComponent(q)}`, { signal: ctrl.signal });
        const data = (await res.json()) as { results?: ObfSuggestion[]; unavailable?: boolean };
        setRemote(data.results ?? []);
        setRemoteState(data.unavailable ? 'unavailable' : 'done');
      } catch {
        if (!ctrl.signal.aborted) setRemoteState('unavailable');
      }
    }, 350);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [query, open]);

  // Start fresh each time the sheet opens.
  useEffect(() => {
    if (open) {
      setMode('search');
      setQuery('');
      setPicked(null);
      setDraft(null);
      setDuplicates([]);
      setStatus(null);
      setChoice(null);
    }
  }, [open]);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return products.filter((p) => `${p.brand} ${p.name} ${p.category}`.toLowerCase().includes(q)).slice(0, MAX_RESULTS);
  }, [products, query]);

  const chooseProduct = (p: Product) => {
    setPicked(p);
    setMode('choose');
  };

  const startManual = () => {
    setDraft(null);
    setMode('form');
  };

  // Called when the manual form is filled in: look for duplicates first.
  const reviewDraft = (input: CustomInput) => {
    const same = findDuplicates(input, products);
    setDraft(input);
    if (same.length > 0) {
      setDuplicates(same);
      setMode('duplicates');
    } else {
      createFromDraft(input);
    }
  };

  const createFromDraft = (input: CustomInput) => {
    setPicked(makeCustomProduct(input));
    setMode('choose');
  };

  const add = () => {
    if (!picked || !status) return;
    // A product entered by hand is saved to the user's own list only now, when they confirm it.
    if (isCustomProduct(picked) && !custom.some((c) => c.id === picked.id)) addCustom(picked);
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

  const title = mode === 'form' ? 'Enter a product' : mode === 'duplicates' ? 'Already here?' : mode === 'choose' ? 'Add to your shelf' : 'Add a product';

  return (
    <Sheet open={open} onClose={onClose} title={title}>
      {mode === 'search' && (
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

          {query.trim() === '' && <p className="text-sm text-muted">Start typing to search Glow Check and the products you’ve added.</p>}
          {query.trim() !== '' && results.length === 0 && <p className="text-sm text-muted">No products match “{query.trim()}”.</p>}

          <ul className="flex flex-col">
            {results.map((p) => {
              const onShelf = saved.includes(p.id);
              const mine = isCustomProduct(p);
              return (
                <li key={p.id} className="border-b border-line last:border-b-0">
                  <button type="button" onClick={() => chooseProduct(p)} className="flex w-full items-center gap-3 py-3 text-left">
                    <Thumb p={p} className="h-14 w-11 shrink-0 rounded" />
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="text-[13px] text-muted">
                        {p.brand}
                        {mine && <span className="ml-2 rounded bg-soft px-1.5 py-0.5 text-[11px] font-semibold text-ink">Entered by you</span>}
                      </span>
                      <span className="text-[15px] font-semibold leading-snug">{p.name}</span>
                      <span className="text-[13px] text-muted">
                        {hasPrice(p) ? `$${lowestPrice(p).price.toFixed(2)}` : 'No price added'}
                        {onShelf ? ' · already on your shelf' : ''}
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>

          {query.trim().length >= 3 && (
            <section aria-label="Suggestions from Open Beauty Facts" className="flex flex-col gap-1 border-t border-line pt-4">
              <p className="text-[12px] font-bold uppercase tracking-[0.1em] text-muted">Suggestions</p>
              {remoteState === 'loading' && <p className="text-sm text-muted">Looking for products…</p>}
              {remoteState === 'unavailable' && <p className="text-sm text-muted">Suggestions aren’t available right now. You can still enter the product yourself.</p>}
              {remoteState === 'done' && remote.length === 0 && <p className="text-sm text-muted">No suggestions found.</p>}
              <ul className="flex flex-col">
                {remote.map((s) => (
                  <li key={s.code} className="border-b border-line last:border-b-0">
                    <button
                      type="button"
                      onClick={() => {
                        setDraft({ brand: s.brand, name: s.name, category: '' });
                        setMode('form');
                      }}
                      className="flex w-full items-center gap-3 py-3 text-left"
                    >
                      {s.imageUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={s.imageUrl} alt="" loading="lazy" referrerPolicy="no-referrer" className="h-14 w-11 shrink-0 rounded bg-soft object-contain" />
                      ) : (
                        <span aria-hidden className="h-14 w-11 shrink-0 rounded bg-soft" />
                      )}
                      <span className="flex min-w-0 flex-col">
                        <span className="text-[13px] text-muted">{s.brand || 'Brand not listed'}</span>
                        <span className="text-[15px] font-semibold leading-snug">{s.name}</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
              <p className="pt-2 text-[12px] text-muted">
                {OBF_ATTRIBUTION}.{' '}
                <a href="https://world.openbeautyfacts.org" target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">
                  Open Beauty Facts
                </a>
              </p>
            </section>
          )}

          {query.trim() !== '' && (
            <button type="button" onClick={startManual} className="flex w-full items-center gap-3 border-t border-line pt-4 text-left">
              <span aria-hidden className="flex h-11 w-11 shrink-0 items-center justify-center rounded bg-soft text-xl font-semibold">+</span>
              <span className="flex min-w-0 flex-col">
                <span className="text-[15px] font-semibold">Add “{query.trim()}” as a new product</span>
                <span className="text-[13px] text-muted">Not listed? Fill in the brand and details. The name is filled in for you.</span>
              </span>
            </button>
          )}

          {query.trim() === '' && (
            <div className="flex flex-col gap-2 border-t border-line pt-4">
              <p className="text-sm text-muted">Can’t find it?</p>
              <button type="button" onClick={startManual} className="btn-secondary self-start">
                Enter it yourself
              </button>
            </div>
          )}
        </div>
      )}

      {mode === 'form' && (
        <ProductForm initial={draft ?? { name: query.trim() }} submitLabel="Continue" onSubmit={reviewDraft} onCancel={() => setMode('search')} />
      )}

      {mode === 'duplicates' && draft && (
        <div className="flex flex-col gap-5">
          <p className="text-[15px] leading-relaxed">This looks like a product that’s already here. Is it the same one?</p>
          <ul className="flex flex-col">
            {duplicates.map((p) => (
              <li key={p.id} className="border-b border-line last:border-b-0">
                <button type="button" onClick={() => chooseProduct(p)} className="flex w-full items-center gap-3 py-3 text-left">
                  <Thumb p={p} className="h-14 w-11 shrink-0 rounded" />
                  <span className="flex min-w-0 flex-col">
                    <span className="text-[13px] text-muted">{p.brand}</span>
                    <span className="text-[15px] font-semibold">{p.name}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
          <button type="button" onClick={() => createFromDraft(draft)} className="btn-secondary self-start">
            No, it’s a different product
          </button>
          <button type="button" onClick={() => setMode('form')} className="self-start text-sm font-semibold text-muted underline underline-offset-4">
            ← Edit what I entered
          </button>
        </div>
      )}

      {mode === 'choose' && picked && (
        <div className="flex flex-col gap-6">
          <button
            type="button"
            onClick={() => {
              setPicked(null);
              setMode(draft ? 'duplicates' : 'search');
            }}
            className="self-start text-sm font-semibold text-muted underline underline-offset-4"
          >
            ← Back
          </button>

          <div className="flex items-center gap-3">
            <Thumb p={picked} className="h-16 w-12 shrink-0 rounded" />
            <div className="flex min-w-0 flex-col">
              <span className="text-[13px] text-muted">
                {picked.brand}
                {isCustomProduct(picked) && <span className="ml-2 rounded bg-soft px-1.5 py-0.5 text-[11px] font-semibold text-ink">Entered by you</span>}
              </span>
              <span className="text-[16px] font-semibold leading-snug">{picked.name}</span>
              {isCustomProduct(picked) && <span className="mt-1 text-[12px] text-muted">Only you can see this product. No ratings or prices are shown for it.</span>}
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
