'use client';

import Link from 'next/link';
import { glowScore, lowestPrice, matchFor } from '@/lib/scoring';
import type { Product, Video } from '@/lib/types';
import { useProfile } from './ProfileProvider';
import { AlertIcon, CheckIcon, PlayIcon } from './Icons';

/** Product photo, or a neutral drawn placeholder until real images are added. */
export function Thumb({ p, className = '' }: { p: Product; className?: string }) {
  if (p.imageUrl) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={p.imageUrl} alt={p.name} className={`bg-soft object-contain ${className}`} />;
  }
  return (
    <div className={`flex items-center justify-center bg-soft ${className}`} aria-hidden>
      <svg viewBox="0 0 54 110" className="h-[70%] max-h-28">
        <rect x="9" y="2" width="36" height="12" rx="2" fill="#D9D9D6" />
        <path d="M6 14 h42 l-3 92 a3 3 0 0 1 -3 3 h-30 a3 3 0 0 1 -3 -3 z" fill="#FFFFFF" stroke="#D9D9D6" strokeWidth="1.5" />
        <rect x="14" y="34" width="26" height="3" fill="#C9C9C5" />
        <rect x="14" y="42" width="18" height="3" fill="#C9C9C5" />
      </svg>
    </div>
  );
}

export const ytThumb = (v: Video) => (v.platform === 'YouTube' && v.videoId ? `https://i.ytimg.com/vi/${v.videoId}/hqdefault.jpg` : null);

/** "Not sponsored" / "Sponsored" / "Unchecked" mark used on videos and reviews. */
export function TrustMark({ sponsored, light = false }: { sponsored: boolean | null; light?: boolean }) {
  if (sponsored === false)
    return (
      <span className={`inline-flex items-center gap-1.5 rounded px-1.5 py-1 text-xs font-bold ${light ? 'bg-white text-ink' : 'text-brand'}`}>
        <span className="flex h-4 w-4 items-center justify-center rounded-[3px] bg-brand text-white">
          <CheckIcon size={11} />
        </span>
        Not sponsored
      </span>
    );
  if (sponsored === true) return <span className="inline-flex rounded bg-[#FFD9A8] px-2 py-1 text-xs font-bold text-[#5C3300]">Sponsored / brand</span>;
  return <span className="inline-flex rounded bg-white/90 px-2 py-1 text-xs font-bold text-muted">Not checked</span>;
}

export function Reasons({ reasons }: { reasons: { text: string; good: boolean }[] }) {
  return (
    <ul className="flex flex-col gap-2.5">
      {reasons.map((r) => (
        <li key={r.text} className="flex items-start gap-3 text-[16px] leading-snug">
          {r.good ? <CheckIcon className="mt-0.5 shrink-0 text-good" label="Good for you" /> : <AlertIcon className="mt-0.5 shrink-0 text-warn" label="Heads up" />}
          <span>{r.text}</span>
        </li>
      ))}
    </ul>
  );
}

/** Row used in results lists. `all` = products in the same category (for the price part of the score). */
export function ProductCard({ p, all, showCompare = true }: { p: Product; all: Product[]; showCompare?: boolean }) {
  const { profile, compare, toggleCompare } = useProfile();
  const { score } = glowScore(p, all);
  const m = matchFor(p, profile);
  const low = lowestPrice(p);
  const rating = profile.hideSponsored ? p.ratingClean : p.ratingAll;
  const inCompare = compare.includes(p.id);
  const vids = p.videos.length;

  return (
    <div className="flex flex-col gap-3.5 border-b border-line py-5">
      <Link href={`/p/${p.id}`} className="flex gap-4 text-ink">
        <Thumb p={p} className="h-[100px] w-[84px] shrink-0 rounded" />
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="text-sm text-muted">{p.brand}</span>
          <span className="font-display text-[20px] font-extrabold leading-tight">{p.name}</span>
          <span className="mt-1 text-[15px]">
            <strong>${low.price.toFixed(2)}</strong> <span className="text-muted">{low.store}</span>
          </span>
          {vids > 0 && (
            <span className="mt-1.5 inline-flex items-center gap-1.5 text-[13px] font-bold">
              <span className="flex h-[18px] w-[18px] items-center justify-center rounded-[3px] bg-night text-white">
                <PlayIcon size={9} />
              </span>
              {vids} videos
            </span>
          )}
        </div>
      </Link>
      {m.firstWarning && <span className="text-sm font-semibold text-warn">! {m.firstWarning}</span>}
      <div className="grid grid-cols-3 gap-2">
        <div className="stat bg-ink text-white">
          <div className="font-display text-xl font-extrabold">{m.match}%</div>
          <div className="text-xs">match</div>
        </div>
        <div className="stat bg-brand-tint">
          <div className="font-display text-xl font-extrabold">{rating.toFixed(1)}★</div>
          <div className="text-xs text-[#4A4458]">Score {score}</div>
        </div>
        {showCompare ? (
          <button
            type="button"
            aria-pressed={inCompare}
            onClick={() => toggleCompare(p.id)}
            disabled={!inCompare && compare.length >= 3}
            className={`rounded-lg border-[1.5px] border-ink text-sm font-bold disabled:opacity-50 ${inCompare ? 'bg-good-tint' : 'bg-white'}`}
          >
            {inCompare ? '✓ Added' : compare.length >= 3 ? 'Full (3)' : '+ Compare'}
          </button>
        ) : (
          <Link href={`/p/${p.id}`} className="flex items-center justify-center rounded-lg border-[1.5px] border-ink text-sm font-bold">
            View
          </Link>
        )}
      </div>
    </div>
  );
}
