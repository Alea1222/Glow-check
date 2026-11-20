'use client';

import Link from 'next/link';
import { glowScore, lowestPrice, matchFor } from '@/lib/scoring';
import type { Product, Video } from '@/lib/types';
import { useProfile } from './ProfileProvider';
import { AlertIcon, CheckIcon, PlayIcon } from './Icons';
import { Bottle, tintOf } from './Bottle';
import { SaveButton } from './SaveButton';

/** Product photo, or a neutral drawn placeholder until real images are added. */
export function Thumb({ p, className = '' }: { p: Product; className?: string }) {
  // A soft pastel backdrop in the product's own color, lit from above like a studio shot.
  // Photos usually have a white background: "multiply" blends it into the backdrop.
  const backdrop = { background: `radial-gradient(ellipse at 50% 30%, #FFFFFF 0%, ${tintOf(p)} 70%)` };
  if (p.imageUrl) {
    return (
      // The photo fills 82% of the box itself. (Percentage padding would be a share of the parent's
      // width, which in a wide list row left no room for the photo at all.)
      <div style={backdrop} className={`flex items-center justify-center ${className}`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={p.imageUrl} alt={p.name} className="h-[82%] w-[82%] object-contain mix-blend-multiply" />
      </div>
    );
  }
  // No photo yet: a drawn product.
  return (
    <div style={backdrop} className={`flex items-end justify-center pb-[7%] ${className}`} aria-hidden>
      <Bottle product={p} fluid className="h-[70%] max-h-56 w-auto" />
    </div>
  );
}

/** The video's thumbnail: the stored one, or YouTube's standard one for its id. */
export const ytThumb = (v: Video) => v.thumbnail ?? (v.platform === 'YouTube' && v.videoId ? `https://i.ytimg.com/vi/${v.videoId}/hqdefault.jpg` : null);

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
export function ProductCard({ p, all, showCompare = true, showCategory = false }: { p: Product; all: Product[]; showCompare?: boolean; showCategory?: boolean }) {
  const { profile, compare, toggleCompare } = useProfile();
  const { score } = glowScore(p, all);
  const m = matchFor(p, profile);
  const low = lowestPrice(p);
  const rating = profile.hideSponsored ? p.ratingClean : p.ratingAll;
  const inCompare = compare.includes(p.id);
  const vids = p.videos.length;

  return (
    <div className="relative flex flex-col gap-3 border-b border-line py-5">
      <SaveButton productId={p.id} name={p.name} className="right-0 top-5" />
      <Link href={`/p/${p.id}`} className="flex gap-4 text-ink">
        <Thumb p={p} className="h-[104px] w-[88px] shrink-0 rounded-xl" />
        <div className="flex min-w-0 flex-1 flex-col gap-0.5 pr-12">
          <span className="text-sm text-muted">
            {p.brand}
            {showCategory && <> · {p.category}</>}
          </span>
          <span className="font-display text-[19px] font-extrabold leading-tight">{p.name}</span>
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
      {/* one compact row: match, rating + score, compare */}
      <div className="flex items-center gap-2">
        <span className="rounded-md bg-ink px-2.5 py-1.5 text-white">
          <span className="font-display text-[16px] font-extrabold">{m.match}%</span> <span className="text-xs">match</span>
        </span>
        <span className="rounded-md bg-brand-tint px-2.5 py-1.5">
          <span className="font-display text-[16px] font-extrabold">{rating === null ? '—' : `${rating.toFixed(1)}★`}</span>{' '}
          <span className="text-xs text-[#4A4458]">{score === null ? 'rating pending' : `Score ${score}`}</span>
        </span>
        {showCompare ? (
          <button
            type="button"
            aria-pressed={inCompare}
            onClick={() => toggleCompare(p.id)}
            disabled={!inCompare && compare.length >= 3}
            className={`ml-auto h-9 shrink-0 rounded-full border-[1.5px] border-ink px-3.5 text-[13px] font-bold disabled:opacity-50 ${inCompare ? 'bg-good-tint' : 'bg-white'}`}
          >
            {inCompare ? '✓ Added' : compare.length >= 3 ? 'Full (3)' : '+ Compare'}
          </button>
        ) : (
          <Link href={`/p/${p.id}`} className="ml-auto flex h-9 shrink-0 items-center rounded-full border-[1.5px] border-ink px-3.5 text-[13px] font-bold">
            View
          </Link>
        )}
      </div>
    </div>
  );
}

/**
 * The still image for a video. YouTube has thumbnail images we can load directly;
 * TikTok doesn't, so TikTok gets a drawn cover with the creator and title.
 */
export function VideoPoster({ v, compact = false }: { v: Video; compact?: boolean }) {
  const img = ytThumb(v);
  // eslint-disable-next-line @next/next/no-img-element
  if (img) return <img src={img} alt="" className="h-full w-full object-cover" loading="lazy" />;
  return (
    <span className="relative flex h-full w-full flex-col justify-end overflow-hidden bg-[#111] p-3 text-left text-white">
      <span aria-hidden className="absolute -right-6 -top-8 h-28 w-28 rounded-full bg-[#25F4EE] opacity-30 blur-2xl" />
      <span aria-hidden className="absolute -bottom-10 -left-6 h-28 w-28 rounded-full bg-[#FE2C55] opacity-30 blur-2xl" />
      <span className="relative text-[10px] font-extrabold uppercase tracking-[0.12em] text-white/70">{v.platform}</span>
      {!compact && <span className="relative mt-1 line-clamp-2 font-display text-[17px] font-bold leading-snug">{v.title}</span>}
      <span className={`relative ${compact ? 'text-[10px]' : 'mt-1 text-xs'} font-semibold text-white/80`}>{v.creator}</span>
    </span>
  );
}
