'use client';

// My Shelf: your products standing on three shelves, Using now, Owned and Wishlist.
// Tap a product to move it, set how much is left or watch its price.
// On a computer you can also drag a product to another shelf.
// The morning and evening routine lives on its own page (/routine).

import Link from 'next/link';
import { useState } from 'react';
import { useProfile } from '@/components/ProfileProvider';
import { Bottle } from '@/components/Bottle';
import { ShelfEditor } from '@/components/ShelfEditor';
import { ShelfEmpty } from '@/components/ShelfEmpty';
import { AddToShelfSheet } from '@/components/AddToShelfSheet';
import { SyncStatus } from '@/components/SyncStatus';
import { Sheet } from '@/components/Sheet';
import {
  SHELF_CATEGORY_LABEL,
  categoriesWithItems,
  entryFor,
  isLow,
  priceChange,
  shelfCategoryOf,
  withCollectionStatus,
  type ShelfCategory,
  type ShelfStatus,
} from '@/lib/shelf';
import { lowestPrice } from '@/lib/scoring';
import { allProductsOf, hasPrice, savedItemsOf } from '@/lib/custom';
import type { Product } from '@/lib/types';

const SHELVES: { status: ShelfStatus; label: string; empty: string }[] = [
  { status: 'using', label: 'Using now', empty: 'What you use every day goes here. It builds your routine.' },
  { status: 'owned', label: 'Owned', empty: 'Products you have but aren’t using right now.' },
  { status: 'later', label: 'Wishlist', empty: 'Products you want to try. Watch their price.' },
];

export function SavedView({ products }: { products: Product[] }) {
  const { saved, ready, shelf, setShelfEntry, custom } = useProfile();
  const [category, setCategory] = useState<ShelfCategory | 'all'>('all');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [dragging, setDragging] = useState<string | null>(null);
  const [over, setOver] = useState<ShelfStatus | null>(null);

  // Every saved product, in the order it was saved. Products we can't find show as a placeholder instead of disappearing.
  const all = allProductsOf(products, custom);
  const items = savedItemsOf(saved, all);
  const categories = categoriesWithItems(items);
  // Keep the category filter valid if its last product is removed.
  const activeCategory = category === 'all' || categories.includes(category) ? category : 'all';
  const shown = items.filter((p) => activeCategory === 'all' || shelfCategoryOf(p) === activeCategory);
  const editing = editingId ? items.find((p) => p.id === editingId) ?? null : null;
  const usingCount = items.filter((p) => entryFor(shelf, p.id).status === 'using').length;

  const moveTo = (id: string, status: ShelfStatus) => {
    const entry = entryFor(shelf, id);
    if (entry.status !== status) setShelfEntry(id, withCollectionStatus(entry, status));
  };

  return (
    <div className="flex flex-col gap-10 px-5 py-10 md:px-10 md:py-16">
      <header className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
        <div className="flex flex-col gap-3">
          <p className="text-[12px] font-bold uppercase tracking-[0.14em] text-muted">Your collection</p>
          <h1 className="font-display text-[56px] font-extrabold leading-[0.9] tracking-[-0.045em] md:text-[96px]">My Shelf</h1>
          {items.length > 0 && (
            <p className="text-[16px] text-muted">
              {items.length} {items.length === 1 ? 'product' : 'products'}. Tap one to move it or update it
              <span className="hidden md:inline">, or drag it to another shelf</span>.
            </p>
          )}
        </div>
        {items.length > 0 && (
          <div className="flex flex-col gap-3 md:items-end">
            <button type="button" onClick={() => setAdding(true)} className="btn-primary w-full md:w-auto md:px-8">
              Add a product
            </button>
            {usingCount > 0 && (
              <Link href="/routine" className="text-center text-sm font-semibold text-ink underline underline-offset-4 hover:text-brand">
                See my routine
              </Link>
            )}
          </div>
        )}
      </header>

      <SyncStatus products={all} />

      {ready && items.length === 0 && <ShelfEmpty onAdd={() => setAdding(true)} />}

      {items.length > 0 && (
        <>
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

          {/* the wall the shelves hang on: soft peach tiles */}
          <div className="-mx-5 flex flex-col gap-12 bg-[linear-gradient(180deg,#FFE6D5_0%,#FCE4EA_100%)] px-5 py-8 md:mx-0 md:rounded-3xl md:px-8 [background-size:100%_100%]">
            {SHELVES.map((s) => {
              // Running-low products stand first, so they're easy to spot.
              const here = shown
                .filter((p) => entryFor(shelf, p.id).status === s.status)
                .sort((a, b) => Number(isLow(entryFor(shelf, b.id))) - Number(isLow(entryFor(shelf, a.id))));
              const canDrop = dragging !== null && entryFor(shelf, dragging).status !== s.status;
              return (
                <section key={s.status} aria-label={s.label} className="flex flex-col gap-2">
                  <div className="flex items-baseline justify-between">
                    <h2 className="font-display text-[26px] font-bold tracking-[-0.02em]">{s.label}</h2>
                    <span className="text-sm text-muted">{here.length}</span>
                  </div>
                  <div
                    onDragOver={(e) => {
                      if (!canDrop) return;
                      e.preventDefault();
                      setOver(s.status);
                    }}
                    onDragLeave={() => setOver((o) => (o === s.status ? null : o))}
                    onDrop={(e) => {
                      e.preventDefault();
                      const id = e.dataTransfer.getData('text/plain');
                      if (id) moveTo(id, s.status);
                      setDragging(null);
                      setOver(null);
                    }}
                    className={`relative rounded-t-md transition-colors ${canDrop ? (over === s.status ? 'bg-brand-tint' : 'bg-soft') : ''}`}
                  >
                    <div className="no-scrollbar flex min-h-[168px] items-end gap-5 overflow-x-auto px-2 pb-3 pt-6">
                      {here.length === 0 ? (
                        <p className="max-w-xs self-center pb-6 text-sm text-muted">{canDrop ? 'Drop it here' : s.empty}</p>
                      ) : (
                        here.map((p) => (
                          <ShelfItem
                            key={p.id}
                            product={p}
                            onOpen={() => setEditingId(p.id)}
                            onDragStart={() => setDragging(p.id)}
                            onDragEnd={() => {
                              setDragging(null);
                              setOver(null);
                            }}
                          />
                        ))
                      )}
                    </div>
                    {/* the plank */}
                    <div aria-hidden className="h-3 rounded-sm border-b-[5px] border-wood-edge bg-wood shadow-[0_8px_14px_-8px_rgba(80,55,20,.45)]" />
                  </div>
                </section>
              );
            })}
          </div>
        </>
      )}

      <AddToShelfSheet open={adding} onClose={() => setAdding(false)} products={all} />

      <Sheet open={editing !== null} onClose={() => setEditingId(null)} title={editing ? `${editing.brand} ${editing.name}` : ''}>
        {editing && <ShelfEditor product={editing} onDone={() => setEditingId(null)} />}
      </Sheet>
    </div>
  );
}

function ShelfItem({ product: p, onOpen, onDragStart, onDragEnd }: { product: Product; onOpen: () => void; onDragStart: () => void; onDragEnd: () => void }) {
  const { shelf } = useProfile();
  const entry = entryFor(shelf, p.id);
  const low = isLow(entry);
  // Only a real price can change; products without a price have nothing to watch.
  const change = entry.status === 'later' && hasPrice(p) ? priceChange(entry, lowestPrice(p).price) : null;

  return (
    <button
      type="button"
      draggable
      onDragStart={(e) => {
        e.dataTransfer.setData('text/plain', p.id);
        e.dataTransfer.effectAllowed = 'move';
        onDragStart();
      }}
      onDragEnd={onDragEnd}
      onClick={onOpen}
      aria-label={`${p.brand} ${p.name}${low ? ', running low' : ''}. Edit`}
      className="group flex w-[92px] shrink-0 flex-col items-center gap-2 text-center"
    >
      <span className="relative flex h-[104px] items-end transition-transform duration-200 ease-out group-hover:-translate-y-1.5 group-hover:-rotate-2 group-active:scale-95 motion-reduce:transition-none motion-reduce:group-hover:transform-none">
        <Bottle product={p} left={entry.status === 'later' ? undefined : entry.left} height={entry.status === 'later' ? 88 : 100} />
        {low && <span className="absolute -right-3 -top-1 rounded-full bg-warn px-1.5 py-0.5 text-[10px] font-bold text-white">Low</span>}
        {change !== null && change < 0 && (
          <span className="absolute -right-4 -top-1 rounded-full bg-good px-1.5 py-0.5 text-[10px] font-bold text-white">−${Math.abs(change).toFixed(0)}</span>
        )}
        {entry.status === 'later' && entry.watchFrom !== undefined && (change === null || change >= 0) && (
          <span className="absolute -right-3 -top-1 rounded-full border border-line bg-white px-1.5 py-0.5 text-[10px] font-bold text-muted">Watching</span>
        )}
      </span>
      <span className="line-clamp-2 text-[12px] font-semibold leading-tight text-ink">{p.name}</span>
    </button>
  );
}
