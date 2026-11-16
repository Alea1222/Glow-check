'use client';

import Link from 'next/link';
import { useProfile } from './ProfileProvider';
import { Thumb } from './ProductBits';
import { describeEntry, type ShelfEntry } from '@/lib/shelf';
import { lowestPrice, matchFor } from '@/lib/scoring';
import type { Product } from '@/lib/types';

const DOT: Record<ShelfEntry['status'], string> = {
  owned: 'bg-ink',
  using: 'bg-brand',
  later: 'bg-taupe',
};

/** One product on the Shelf, standing on the shelf line like an object in a collection. */
export function ShelfCard({ product: p, entry, onEdit }: { product: Product; entry: ShelfEntry; onEdit: () => void }) {
  const { profile } = useProfile();
  const match = matchFor(p, profile).match;
  const price = lowestPrice(p).price;

  return (
    <article className="flex flex-col gap-4">
      <Link href={`/p/${p.id}`} aria-label={`${p.brand} ${p.name}`} className="block border-b-2 border-ink">
        <Thumb p={p} className="h-[240px] w-full rounded-none md:h-[300px]" />
      </Link>
      <div className="flex min-w-0 flex-col gap-1">
        <span className="text-[13px] text-muted">{p.brand}</span>
        <Link href={`/p/${p.id}`} className="font-display text-[19px] font-bold leading-tight tracking-[-0.01em] text-ink">
          {p.name}
        </Link>
        <span className="text-sm text-muted">
          ${price.toFixed(2)} · {match}% match
        </span>
        <span className="mt-1 flex items-center gap-2 text-[13px] font-semibold text-ink">
          <span className={`h-2 w-2 shrink-0 rounded-full ${DOT[entry.status]}`} aria-hidden />
          {describeEntry(entry)}
        </span>
      </div>
      <button type="button" onClick={onEdit} className="self-start text-sm font-semibold text-ink underline underline-offset-4 hover:text-brand">
        Edit
      </button>
    </article>
  );
}
