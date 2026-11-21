'use client';

// The product page's video section: filters, then a row of tall video cards you swipe through
// sideways. Tapping one opens the full-screen feed (components/VideoFeed.tsx), where you swipe
// up and down between videos, TikTok-style.

import { useMemo, useState } from 'react';
import { VideoPoster } from './ProductBits';
import { PlayIcon } from './Icons';
import { VideoFeed } from './VideoFeed';
import { FILTERS, clock, compact, statsLine, type VideoFilter } from '@/lib/videos/display';
import type { Video } from '@/lib/types';

/** A small sponsorship mark on a card: same three states as TrustMark. */
function CardTrust({ v }: { v: Video }) {
  if (v.sponsored === true) return <span className="rounded bg-[#FFD9A8] px-1.5 py-0.5 text-[10px] font-bold text-[#5C3300]">Sponsored</span>;
  if (v.sponsored === false) return <span className="rounded bg-white px-1.5 py-0.5 text-[10px] font-bold text-brand">✓ Not sponsored</span>;
  return <span className="rounded bg-black/55 px-1.5 py-0.5 text-[10px] font-bold text-white/80">Not checked</span>;
}

export function VideoBrowser({ videos, hideSponsored, onShowSponsored }: { videos: Video[]; hideSponsored: boolean; onShowSponsored: () => void }) {
  const [filter, setFilter] = useState<VideoFilter>('all');
  const [open, setOpen] = useState<number | null>(null);

  const visible = useMemo(() => videos.filter((v) => !(hideSponsored && v.sponsored === true)), [videos, hideSponsored]);
  const hidden = videos.length - visible.length;
  // Only filters that have videos, and the platform ones only when both platforms are there.
  const both = visible.some((v) => v.platform === 'YouTube') && visible.some((v) => v.platform === 'TikTok');
  const filters = FILTERS.map((f) => ({ ...f, n: visible.filter(f.test).length })).filter(
    (f) => f.key === 'all' || (f.n > 0 && f.n < visible.length && (both || (f.key !== 'YouTube' && f.key !== 'TikTok'))),
  );
  const list = visible.filter(FILTERS.find((f) => f.key === filter)!.test);
  const now = new Date();

  if (videos.length === 0) return <p className="px-4 pb-5 text-sm text-[#CFCFCF]">No videos yet for this product.</p>;

  return (
    <div>
      {filters.length > 1 && (
        <div role="tablist" aria-label="Filter videos" className="no-scrollbar flex gap-1.5 overflow-x-auto px-4 pb-3">
          {filters.map((f) => (
            <button
              key={f.key}
              type="button"
              role="tab"
              aria-selected={filter === f.key}
              onClick={() => setFilter(f.key)}
              className={`h-8 shrink-0 rounded-full border px-3 text-[13px] font-semibold ${filter === f.key ? 'border-white bg-white text-night' : 'border-[#444] text-white hover:border-[#777]'}`}
            >
              {f.label} <span className={filter === f.key ? 'text-night/60' : 'text-white/50'}>{f.n}</span>
            </button>
          ))}
        </div>
      )}

      {list.length > 0 ? (
        <>
          {/* swipe sideways through tall cards; tap one to watch full screen */}
          <ul className="no-scrollbar flex snap-x snap-mandatory gap-3 overflow-x-auto scroll-px-4 px-4 pb-3">
            {list.map((v, i) => (
              <li key={v.url} className="w-[44%] max-w-[210px] shrink-0 snap-start md:w-[190px]">
                <button type="button" onClick={() => setOpen(i)} aria-label={`Watch: ${v.title}, by ${v.creator}`} className="group relative block aspect-[9/16] w-full overflow-hidden rounded-xl bg-[#222] text-left">
                  <VideoPoster v={v} compact />
                  <span aria-hidden className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/10 to-black/40" />
                  <span className="absolute left-2 top-2">
                    <CardTrust v={v} />
                  </span>
                  <span className="absolute right-2 top-2 rounded bg-black/60 px-1.5 py-0.5 text-[10px] font-bold">{v.platform}</span>
                  {v.startSec !== undefined && <span className="absolute right-2 top-8 rounded bg-[#9FE0B5] px-1.5 py-0.5 text-[10px] font-bold text-night">from {clock(v.startSec) ?? '0:00'}</span>}
                  <span className="absolute inset-0 flex items-center justify-center">
                    <span className="flex h-11 w-11 items-center justify-center rounded-full bg-white/90 text-night opacity-90 transition-transform group-hover:scale-110">
                      <PlayIcon size={18} />
                    </span>
                  </span>
                  <span className="absolute inset-x-0 bottom-0 p-2.5">
                    <span className="block text-[10px] font-bold uppercase tracking-[0.08em] text-[#C9B8FF]">
                      {v.tags?.includes('critical') ? 'Critical' : v.tags?.includes('expert') ? 'Expert' : v.type === 'howto' ? 'How-to' : v.tags?.includes('comparison') ? 'Comparison' : 'Review'}
                    </span>
                    <span className="mt-0.5 line-clamp-3 text-[13px] font-semibold leading-snug">{v.title}</span>
                    <span className="mt-1 flex items-center justify-between gap-1 text-[11px] text-white/75">
                      <span className="truncate">{v.creator}</span>
                      {/* likes only while fresh (YouTube's 30-day rule, same check as the feed) */}
                      <span className="shrink-0">{v.likes != null && statsLine(v, now) ? `♥ ${compact(v.likes)}` : clock(v.durationSec) ?? ''}</span>
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
          <p className="px-4 pb-1 text-xs text-[#A9A9A9]">Tap a video to watch full screen, then swipe up for the next one.</p>
        </>
      ) : (
        <p className="px-4 pb-2 text-sm text-[#CFCFCF]">{visible.length === 0 ? 'So far we’ve only found sponsored or brand videos for this product.' : 'No videos of this kind yet.'}</p>
      )}

      {hideSponsored && hidden > 0 && (
        <p className="px-4 pb-4 pt-1 text-xs text-[#A9A9A9]">
          {hidden} sponsored or brand video{hidden === 1 ? '' : 's'} hidden.{' '}
          <button type="button" className="underline" onClick={onShowSponsored}>
            Show them
          </button>
        </p>
      )}

      {open !== null && <VideoFeed videos={list} start={open} onClose={() => setOpen(null)} />}
    </div>
  );
}
