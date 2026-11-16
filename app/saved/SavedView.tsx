'use client';

import { useState } from 'react';
import { useProfile } from '@/components/ProfileProvider';
import { ShelfCard } from '@/components/ShelfCard';
import { ShelfEditor } from '@/components/ShelfEditor';
import { ShelfEmpty } from '@/components/ShelfEmpty';
import { AddToShelfSheet } from '@/components/AddToShelfSheet';
import { Sheet } from '@/components/Sheet';
import {
  SHELF_CATEGORY_LABEL,
  categoriesWithItems,
  entryFor,
  routineGroups,
  visibleShelfIds,
  type ShelfCategory,
  type ShelfFilter,
} from '@/lib/shelf';
import type { Product } from '@/lib/types';

const STATUS_TABS: { value: ShelfFilter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'owned', label: 'Owned' },
  { value: 'using', label: 'Using' },
  { value: 'later', label: 'Wishlist' },
];

// When showing everything, the collection is arranged in three shelves by status.
const SHELVES = [
  { status: 'using', label: 'Using now' },
  { status: 'owned', label: 'Owned' },
  { status: 'later', label: 'Wishlist' },
] as const;

export function SavedView({ products }: { products: Product[] }) {
  const { saved, ready, shelf } = useProfile();
  const [status, setStatus] = useState<ShelfFilter>('all');
  const [category, setCategory] = useState<ShelfCategory | 'all'>('all');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);

  // Saved products that exist in the catalogue, in the order they were saved.
  const items = saved.map((id) => products.find((p) => p.id === id)).filter(Boolean) as Product[];
  const ids = items.map((p) => p.id);
  const byId = (id: string) => items.find((p) => p.id === id)!;
  const categories = categoriesWithItems(items);
  // Keep the category filter valid if its last product is removed.
  const activeCategory = category === 'all' || categories.includes(category) ? category : 'all';
  const visible = visibleShelfIds(items, shelf, status, activeCategory);
  const groups = routineGroups(ids, shelf);
  const hasRoutine = groups.morning.length > 0 || groups.evening.length > 0;
  const editing = editingId ? items.find((p) => p.id === editingId) ?? null : null;

  return (
    <div className="flex flex-col gap-12 px-5 py-10 md:px-10 md:py-16">
      {/* masthead */}
      <header className="flex flex-col gap-8 md:flex-row md:items-end md:justify-between">
        <div className="flex flex-col gap-4">
          <p className="text-[12px] font-bold uppercase tracking-[0.14em] text-muted">Your collection</p>
          <h1 className="font-display text-[64px] font-extrabold leading-[0.9] tracking-[-0.045em] md:text-[128px]">My Shelf</h1>
          <p className="max-w-md text-[17px] leading-relaxed text-muted">What you own, what you use now, and what you want to try next.</p>
        </div>
        {ids.length > 0 && (
          <button type="button" onClick={() => setAdding(true)} className="btn-primary w-full md:w-auto md:px-8">
            Add a product
          </button>
        )}
      </header>

      {ready && ids.length === 0 && <ShelfEmpty onAdd={() => setAdding(true)} />}

      {ids.length > 0 && (
        <>
          {/* status: large words, not tabs */}
          <div role="tablist" aria-label="Filter by status" className="no-scrollbar -mx-5 flex gap-8 overflow-x-auto px-5 md:mx-0 md:px-0">
            {STATUS_TABS.map((t) => {
              const on = status === t.value;
              return (
                <button
                  key={t.value}
                  type="button"
                  role="tab"
                  aria-selected={on}
                  onClick={() => setStatus(t.value)}
                  className={`shrink-0 font-display text-[30px] font-extrabold leading-none tracking-[-0.02em] md:text-[40px] ${on ? 'text-ink' : 'text-muted hover:text-ink'}`}
                >
                  {t.label}
                </button>
              );
            })}
          </div>

          {/* category chips (only when more than one category is present) */}
          {categories.length > 1 && (
            <div role="group" aria-label="Filter by category" className="no-scrollbar -mx-5 flex gap-2 overflow-x-auto px-5 md:mx-0 md:px-0">
              {(['all', ...categories] as const).map((c) => {
                const on = activeCategory === c;
                return (
                  <button key={c} type="button" aria-pressed={on} onClick={() => setCategory(c)} className={`${on ? 'chip-on' : 'chip'} shrink-0`}>
                    {c === 'all' ? 'All categories' : SHELF_CATEGORY_LABEL[c]}
                  </button>
                );
              })}
            </div>
          )}

          {/* routines: a timeline, not a panel */}
          {hasRoutine && status === 'using' && (
            <section aria-label="Routines" className="grid grid-cols-2 gap-8 border-y-2 border-ink py-8">
              {(['morning', 'evening'] as const).map((r) => (
                <div key={r} className="flex min-w-0 flex-col gap-4">
                  <h2 className="font-display text-[28px] font-bold tracking-[-0.02em]">{r === 'morning' ? 'Morning' : 'Evening'}</h2>
                  {groups[r].length === 0 ? (
                    <p className="text-sm text-muted">Nothing yet</p>
                  ) : (
                    <ol className="flex flex-col gap-2 text-[16px] font-medium">
                      {groups[r].map((id, i) => (
                        <li key={id} className="flex gap-3 leading-snug">
                          <span className="w-6 shrink-0 text-muted">{String(i + 1).padStart(2, '0')}</span>
                          {byId(id).name}
                        </li>
                      ))}
                    </ol>
                  )}
                </div>
              ))}
            </section>
          )}

          {/* collection */}
          {visible.length === 0 ? (
            <p className="py-10 text-center text-sm text-muted">Nothing here yet. Try another filter.</p>
          ) : status === 'all' ? (
            <div className="flex flex-col gap-16">
              {SHELVES.map((s) => {
                const shelfIds = visible.filter((id) => entryFor(shelf, id).status === s.status);
                if (shelfIds.length === 0) return null;
                return (
                  <section key={s.status} aria-label={s.label} className="flex flex-col gap-8">
                    <div className="flex items-baseline justify-between border-b border-ink pb-3">
                      <h2 className="font-display text-[28px] font-bold tracking-[-0.02em]">{s.label}</h2>
                      <span className="text-sm text-muted">{shelfIds.length}</span>
                    </div>
                    <div className="grid grid-cols-2 gap-x-6 gap-y-12 md:grid-cols-3 xl:grid-cols-4">
                      {shelfIds.map((id) => (
                        <ShelfCard key={id} product={byId(id)} entry={entryFor(shelf, id)} onEdit={() => setEditingId(id)} />
                      ))}
                    </div>
                  </section>
                );
              })}
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-x-6 gap-y-12 md:grid-cols-3 xl:grid-cols-4">
              {visible.map((id) => (
                <ShelfCard key={id} product={byId(id)} entry={entryFor(shelf, id)} onEdit={() => setEditingId(id)} />
              ))}
            </div>
          )}
        </>
      )}

      <AddToShelfSheet open={adding} onClose={() => setAdding(false)} products={products} />

      <Sheet open={editing !== null} onClose={() => setEditingId(null)} title={editing ? `${editing.brand} ${editing.name}` : ''}>
        {editing && <ShelfEditor productId={editing.id} onDone={() => setEditingId(null)} />}
      </Sheet>
    </div>
  );
}
