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
    <div className="flex flex-col gap-8 px-5 py-8 md:px-6">
      {/* Introduction */}
      <header className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div className="flex max-w-xl flex-col gap-2">
          <h1 className="h1">My Shelf</h1>
          <p className="text-[15px] leading-relaxed text-muted">Organise the products you own, the ones you use now, and the ones you want to try next.</p>
        </div>
        {ids.length > 0 && (
          <button type="button" onClick={() => setAdding(true)} className="btn-primary w-full md:w-auto md:px-6">
            Add a product
          </button>
        )}
      </header>

      {ready && ids.length === 0 && <ShelfEmpty onAdd={() => setAdding(true)} />}

      {ids.length > 0 && (
        <>
          {/* status tabs */}
          <div role="tablist" aria-label="Filter by status" className="no-scrollbar -mx-5 flex gap-6 overflow-x-auto border-b border-line px-5 md:mx-0 md:px-0">
            {STATUS_TABS.map((t) => {
              const on = status === t.value;
              return (
                <button
                  key={t.value}
                  type="button"
                  role="tab"
                  aria-selected={on}
                  onClick={() => setStatus(t.value)}
                  className={`-mb-px shrink-0 border-b-2 pb-3 text-[15px] font-semibold ${on ? 'border-ink text-ink' : 'border-transparent text-muted hover:text-ink'}`}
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

          {/* routines: compact, two columns */}
          {hasRoutine && (
            <section aria-label="Routines" className="grid grid-cols-2 gap-6 rounded-xl bg-soft px-5 py-4">
              {(['morning', 'evening'] as const).map((r) => (
                <div key={r} className="flex min-w-0 flex-col gap-2">
                  <h2 className="text-[12px] font-bold uppercase tracking-[0.08em] text-muted">{r === 'morning' ? 'Morning' : 'Evening'}</h2>
                  {groups[r].length === 0 ? (
                    <p className="text-sm text-muted">Nothing yet</p>
                  ) : (
                    <ul className="flex flex-col gap-1 text-[14px] font-medium">
                      {groups[r].map((id) => (
                        <li key={id} className="leading-snug">
                          {byId(id).name}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              ))}
            </section>
          )}

          {/* collection */}
          {visible.length === 0 ? (
            <p className="py-10 text-center text-sm text-muted">Nothing here yet. Try another filter.</p>
          ) : (
            <div className="grid gap-x-8 md:grid-cols-2 xl:grid-cols-3">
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
