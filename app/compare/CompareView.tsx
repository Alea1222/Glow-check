'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useProfile } from '@/components/ProfileProvider';
import { Thumb } from '@/components/ProductBits';
import { BackIcon } from '@/components/Icons';
import { glowScore, lowestPrice, matchFor } from '@/lib/scoring';
import type { Product } from '@/lib/types';

type Row = { label: string; cells: string[]; values?: number[]; higherIsBetter?: boolean };

export function CompareView({ products }: { products: Product[] }) {
  const router = useRouter();
  const { profile, compare, toggleCompare } = useProfile();
  const chosen = compare.map((id) => products.find((p) => p.id === id)).filter(Boolean) as Product[];

  if (chosen.length < 2) {
    return (
      <div className="mx-auto flex max-w-md flex-col items-center gap-3 px-6 py-16 text-center">
        <h1 className="text-xl font-extrabold">Pick at least 2 products</h1>
        <p className="text-sm text-muted">Tap “+ Compare” on any product, then come back here.</p>
        <Link href="/home" className="btn-primary mt-2">
          Find products
        </Link>
      </div>
    );
  }

  const info = chosen.map((p) => {
    const cat = products.filter((x) => x.category === p.category);
    return { p, score: glowScore(p, cat).score, match: matchFor(p, profile).match, low: lowestPrice(p), rating: profile.hideSponsored ? p.ratingClean : p.ratingAll };
  });

  const rows: Row[] = [
    { label: 'Lowest price', cells: info.map((x) => `$${x.low.price.toFixed(2)}`), values: info.map((x) => x.low.price), higherIsBetter: false },
    { label: 'Match for you', cells: info.map((x) => `${x.match}%`), values: info.map((x) => x.match), higherIsBetter: true },
    { label: 'Glow Score', cells: info.map((x) => (x.score === null ? 'Pending' : String(x.score))), values: info.map((x) => x.score ?? -1), higherIsBetter: true },
    { label: 'Real-user rating', cells: info.map((x) => (x.rating === null ? 'Pending' : `${x.rating.toFixed(1)}★`)), values: info.map((x) => x.rating ?? -1), higherIsBetter: true },
    ...(info.some((x) => x.p.expertRating !== null)
      ? [{ label: 'Expert rating', cells: info.map((x) => (x.p.expertRating === null ? 'Pending' : `${x.p.expertRating}/10`)), values: info.map((x) => x.p.expertRating ?? -1), higherIsBetter: true }]
      : []),
    { label: 'Videos', cells: info.map((x) => `${x.p.videos.length}`), values: info.map((x) => x.p.videos.length), higherIsBetter: true },
    { label: 'Fragrance', cells: info.map((x) => (x.p.fragrance ? 'Added fragrance' : 'Fragrance-free')), values: info.map((x) => (x.p.fragrance ? 0 : 1)), higherIsBetter: true },
    { label: 'Texture', cells: info.map((x) => x.p.texture) },
    { label: 'Key ingredients', cells: info.map((x) => x.p.keyIngredients.slice(0, 2).map((k) => k.name).join(', ')) },
    { label: 'Top complaint', cells: info.map((x) => x.p.complaint || 'None found yet') },
  ];

  const best = (r: Row) => {
    if (!r.values) return -1;
    const target = r.higherIsBetter ? Math.max(...r.values) : Math.min(...r.values);
    return r.values.indexOf(target);
  };
  const bestFor = [...info].sort((a, b) => b.match - a.match)[0];
  const cheapest = [...info].sort((a, b) => a.low.price - b.low.price)[0];
  const cols = { gridTemplateColumns: `repeat(${chosen.length}, minmax(0, 1fr))` };

  return (
    <div className="flex flex-col px-4 pb-6">
      <div className="flex items-center gap-1 pt-3">
        <button type="button" aria-label="Back" onClick={() => router.back()} className="flex h-11 w-11 items-center justify-center rounded-md">
          <BackIcon />
        </button>
        <h1 className="text-lg font-extrabold">Compare</h1>
      </div>

      <div className="mb-3.5 mt-1 grid grid-cols-2 gap-2">
        <div className="flex flex-col gap-0.5 rounded-md bg-brand-tint p-3">
          <span className="text-[11px] font-extrabold uppercase tracking-[0.06em] text-brand-dark">Best for you</span>
          <span className="text-sm font-extrabold leading-tight">{bestFor.p.name}</span>
          <span className="text-xs text-muted">{bestFor.match}% match</span>
        </div>
        <div className="flex flex-col gap-0.5 rounded-md bg-good-tint p-3">
          <span className="text-[11px] font-extrabold uppercase tracking-[0.06em] text-good">Cheapest</span>
          <span className="text-sm font-extrabold leading-tight">{cheapest.p.name}</span>
          <span className="text-xs text-muted">
            ${cheapest.low.price.toFixed(2)} at {cheapest.low.store}
          </span>
        </div>
      </div>

      <div className="sticky top-[var(--top-bar)] z-10 grid gap-2 transition-[top] duration-300 border-b border-line bg-white pb-2.5 md:top-16" style={cols}>
        {info.map(({ p }) => (
          <div key={p.id} className="flex flex-col gap-1.5">
            <Thumb p={p} className="h-[70px] w-full rounded-md" />
            <Link href={`/p/${p.id}`} className="text-[13px] font-extrabold leading-tight">
              {p.name}
            </Link>
            <button type="button" onClick={() => toggleCompare(p.id)} className="self-start text-xs font-semibold text-muted underline">
              Remove
            </button>
          </div>
        ))}
      </div>

      {rows.map((r) => {
        const b = best(r);
        return (
          <div key={r.label} className="flex flex-col gap-2 border-b border-[#F0EBF1] py-3">
            <span className="text-[11px] font-extrabold uppercase tracking-[0.06em] text-muted">{r.label}</span>
            <div className="grid gap-2" style={cols}>
              {r.cells.map((c, i) => (
                <span key={i} className={`rounded-lg px-2 py-1.5 text-sm leading-snug ${i === b ? 'bg-good-tint font-extrabold text-good-dark' : 'font-semibold'}`}>
                  {c}
                </span>
              ))}
            </div>
          </div>
        );
      })}
      <p className="mt-3 text-xs leading-relaxed text-muted">Green = best in that row. Match uses your current profile.</p>
    </div>
  );
}
