'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useProfile } from '@/components/ProfileProvider';
import { ProductCard } from '@/components/ProductBits';
import { BackIcon } from '@/components/Icons';
import { CATEGORY_TREE, groupOf, slugify } from '@/lib/constants';
import { glowScore, lowestPrice, matchFor } from '@/lib/scoring';
import type { Product } from '@/lib/types';

type Sort = 'match' | 'score' | 'price';

export function ResultsView({ category, known, products }: { category: string; known: boolean; products: Product[] }) {
  const { profile, compare, clearCompare } = useProfile();
  const [sort, setSort] = useState<Sort>('match');
  const [fragranceFree, setFragranceFree] = useState(false);
  const [inBudget, setInBudget] = useState(false);
  const group = groupOf(category);

  const list = useMemo(() => {
    let xs = products.map((p) => ({ p, m: matchFor(p, profile).match, s: glowScore(p, products).score, price: lowestPrice(p).price }));
    if (fragranceFree) xs = xs.filter((x) => !x.p.fragrance);
    if (inBudget) xs = xs.filter((x) => !matchFor(x.p, profile).reasons.some((r) => !r.good && r.text.includes('budget')));
    xs.sort((a, b) => (sort === 'match' ? b.m - a.m : sort === 'score' ? (b.s ?? -1) - (a.s ?? -1) : a.price - b.price));
    return xs.map((x) => x.p);
  }, [products, profile, sort, fragranceFree, inBudget]);

  const comparing = compare.length;

  return (
    <div className="flex flex-col">
      <div className="flex items-center gap-1 px-2 pt-4">
        <Link href="/home" aria-label="Back" className="flex h-11 w-11 items-center justify-center rounded-xl">
          <BackIcon />
        </Link>
        <span className="sr-only">Back</span>
      </div>
      <div className="px-4">
        <p className="text-[15px] text-muted">{group}</p>
        <h1 className="h1 mt-0.5">{category}</h1>
      </div>

      {known && (
        <div className="no-scrollbar mt-4 flex gap-5 overflow-x-auto border-b border-line px-4">
          {CATEGORY_TREE[group].subs.map((c) => (
            <Link
              key={c}
              href={`/c/${slugify(c)}`}
              aria-current={c === category ? 'page' : undefined}
              className={`-mb-px shrink-0 border-b-2 py-2.5 text-[15px] font-semibold ${c === category ? 'border-ink text-ink' : 'border-transparent text-muted'}`}
            >
              {c}
            </Link>
          ))}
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
          <ProductCard key={p.id} p={p} all={products} />
        ))}
      </div>

      {list.length === 0 && (
        <div className="mx-4 mt-4 flex flex-col items-center gap-2 rounded-md bg-soft px-5 py-7 text-center">
          <span className="text-base font-extrabold">{products.length ? 'No matches with these filters' : 'No products here yet'}</span>
          <span className="text-[13px] leading-relaxed text-muted">
            {products.length ? 'Try turning off a filter.' : 'We’re still researching this category. Moisturizers are live now.'}
          </span>
          {!products.length && (
            <Link href="/c/moisturizer" className="btn-secondary mt-1.5 h-10">
              Show moisturizers
            </Link>
          )}
        </div>
      )}

      {comparing > 0 && (
        <div className="fixed inset-x-0 bottom-[72px] z-20 border-t border-line bg-white md:bottom-0">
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
