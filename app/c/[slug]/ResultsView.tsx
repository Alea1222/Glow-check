'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useProfile } from '@/components/ProfileProvider';
import { ProductCard } from '@/components/ProductBits';
import { BackIcon } from '@/components/Icons';
import { CATEGORY_TREE, groupOf, slugify } from '@/lib/constants';
import { glowScore, lowestPrice, matchFor } from '@/lib/scoring';
import type { Product } from '@/lib/types';

type Sort = 'match' | 'score' | 'price';

export function ResultsView({
  title,
  group: groupIn,
  isGroup = false,
  known,
  products,
  counts,
}: {
  /** The category ("Sunscreen") or, on a group page, the group ("Skincare"). */
  title: string;
  group?: string;
  isGroup?: boolean;
  known: boolean;
  products: Product[];
  /** Products per category across the whole catalog. */
  counts: Record<string, number>;
}) {
  const { profile, compare, clearCompare } = useProfile();
  const [sort, setSort] = useState<Sort>('match');
  const [fragranceFree, setFragranceFree] = useState(false);
  const [inBudget, setInBudget] = useState(false);
  const group = groupIn ?? groupOf(title);
  // The price part of the Glow Score compares a product with others of the same kind, even on a group page.
  const sameKind = (p: Product) => products.filter((x) => x.category === p.category);
  const live = Object.keys(counts).filter((c) => counts[c] > 0);

  const list = useMemo(() => {
    let xs = products.map((p) => ({ p, m: matchFor(p, profile).match, s: glowScore(p, products.filter((x) => x.category === p.category)).score, price: lowestPrice(p).price }));
    if (fragranceFree) xs = xs.filter((x) => !x.p.fragrance);
    if (inBudget) xs = xs.filter((x) => !matchFor(x.p, profile).reasons.some((r) => !r.good && r.text.includes('budget')));
    xs.sort((a, b) => (sort === 'match' ? b.m - a.m : sort === 'score' ? (b.s ?? -1) - (a.s ?? -1) : a.price - b.price));
    return xs.map((x) => x.p);
  }, [products, profile, sort, fragranceFree, inBudget]);

  const comparing = compare.length;
  // Lift the chat button above the compare bar while it shows.
  const hasCompare = comparing > 0;
  useEffect(() => {
    if (!hasCompare) return;
    document.documentElement.style.setProperty('--bottom-extra', '4.25rem');
    return () => document.documentElement.style.setProperty('--bottom-extra', '0px');
  }, [hasCompare]);

  return (
    <div className="flex flex-col">
      <div className="flex items-center gap-1 px-2 pt-4">
        <Link href="/home" aria-label="Back" className="flex h-11 w-11 items-center justify-center rounded-xl">
          <BackIcon />
        </Link>
        <span className="sr-only">Back</span>
      </div>
      <div className="px-4">
        <p className="text-[15px] text-muted">{isGroup ? 'Shop all' : group}</p>
        <h1 className="h1 mt-0.5">{title}</h1>
      </div>

      {known && (
        <div className="no-scrollbar mt-4 flex gap-5 overflow-x-auto border-b border-line px-4">
          {/* "All" (the whole group) first, then each type; types with products come first and show how many */}
          {[group, ...[...CATEGORY_TREE[group].subs].sort((a, b) => Number((counts[b] ?? 0) > 0) - Number((counts[a] ?? 0) > 0))].map((c) => {
            const isAll = c === group;
            const on = isAll ? isGroup : c === title && !isGroup;
            const n = isAll ? CATEGORY_TREE[group].subs.reduce((s, x) => s + (counts[x] ?? 0), 0) : counts[c] ?? 0;
            return (
              <Link
                key={c}
                href={`/c/${slugify(c)}`}
                aria-current={on ? 'page' : undefined}
                className={`-mb-px flex shrink-0 items-baseline gap-1.5 border-b-2 py-2.5 text-[15px] font-semibold ${on ? 'border-ink text-ink' : n > 0 ? 'border-transparent text-ink/70' : 'border-transparent text-muted/70'}`}
              >
                {isAll ? 'All' : c}
                {n > 0 && <span className="text-xs font-bold text-muted">{n}</span>}
              </Link>
            );
          })}
        </div>
      )}

      <div className="no-scrollbar flex gap-2 overflow-x-auto px-4 pb-1 pt-4">
        <button type="button" aria-pressed={fragranceFree} className={fragranceFree ? 'chip-on' : 'chip'} onClick={() => setFragranceFree(!fragranceFree)}>
          {fragranceFree ? '✓ ' : ''}Fragrance-free
        </button>
        <button type="button" aria-pressed={inBudget} className={inBudget ? 'chip-on' : 'chip'} onClick={() => setInBudget(!inBudget)}>
          {inBudget ? '✓ ' : ''}In my budget ({profile.budget})
        </button>
      </div>

      <div className="flex items-center justify-between gap-2 px-4 pb-1 pt-2">
        <span className="text-xs text-muted">
          {list.length} products
        </span>
        <div className="flex gap-0.5 rounded-md bg-soft p-[3px]">
          {(['match', 'score', 'price'] as Sort[]).map((s) => (
            <button
              key={s}
              type="button"
              aria-pressed={sort === s}
              onClick={() => setSort(s)}
              className={`h-7 rounded px-2.5 text-xs capitalize ${sort === s ? 'bg-white font-bold shadow-sm' : 'font-semibold text-muted'}`}
            >
              {s}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 px-4 md:grid-cols-2 md:gap-x-8">
        {list.map((p) => (
          <ProductCard key={p.id} p={p} all={sameKind(p)} showCategory={isGroup} />
        ))}
      </div>

      {list.length === 0 && (
        <div className="mx-4 mt-4 flex flex-col items-center gap-2 rounded-md bg-soft px-5 py-7 text-center">
          <span className="text-base font-extrabold">{products.length ? 'No matches with these filters' : 'No products here yet'}</span>
          <span className="text-[13px] leading-relaxed text-muted">
            {products.length
              ? 'Try turning off a filter.'
              : `We’re still adding ${isGroup ? title.toLowerCase() : 'this category'}. In the meantime, try one of these:`}
          </span>
          {!products.length && live[0] && (
            <div className="mt-1.5 flex flex-wrap justify-center gap-2">
              {live.map((c) => (
                <Link key={c} href={`/c/${slugify(c)}`} className="btn-secondary h-10">
                  {c}
                </Link>
              ))}
            </div>
          )}
        </div>
      )}

      {comparing > 0 && (
        <div className="fixed inset-x-0 bottom-[var(--bottom-bar)] z-20 border-t border-line bg-white transition-[bottom] duration-300 md:bottom-0">
          <div className="mx-auto flex max-w-5xl items-center gap-3 px-5 py-2.5">
            <div className="flex flex-1 flex-col">
              <span className="text-sm font-extrabold">{comparing} of 3 selected</span>
              <button type="button" onClick={clearCompare} className="self-start text-xs font-semibold text-muted underline">
                Clear
              </button>
            </div>
            {comparing >= 2 ? (
              <Link href="/compare" className="btn-primary">
                Compare
              </Link>
            ) : (
              <span className="text-xs text-muted">Add one more to compare</span>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
