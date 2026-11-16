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

/** One product on the Shelf: a clean card with a single Edit control. */
export function ShelfCard({ product: p, entry, onEdit }: { product: Product; entry: ShelfEntry; onEdit: () => void }) {
  const { profile } = useProfile();
  const match = matchFor(p, profile).match;
  const price = lowestPrice(p).price;

  return (
    <article className="flex gap-4 border-b border-line py-5">
      <Link href={`/p/${p.id}`} className="shrink-0" aria-label={`${p.brand} ${p.name}`}>
        <Thumb p={p} className="h-[108px] w-[88px] rounded-md" />
      </Link>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="text-[13px] text-muted">{p.brand}</span>
        <Link href={`/p/${p.id}`} className="text-[16px] font-semibold leading-snug text-ink">
          {p.name}
        </Link>
        <span className="text-sm text-muted">
          ${price.toFixed(2)} · {match}% match
        </span>
        <span className="mt-auto flex items-center gap-2 pt-2 text-[13px] font-semibold text-ink">
          <span className={`h-2 w-2 shrink-0 rounded-full ${DOT[entry.status]}`} aria-hidden />
          {describeEntry(entry)}
        </span>
      </div>
      <button type="button" onClick={onEdit} className="self-start rounded-md border border-line px-3 py-1.5 text-[13px] font-semibold text-ink hover:bg-soft">
        Edit
      </button>
    </article>
  );
}
