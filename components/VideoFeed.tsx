'use client';

// Full-screen, TikTok-style video feed: swipe up / down (or use the arrows / arrow keys) to move
// between videos. Only the video on screen loads its player (muted at first, as phones require for
// autoplay); the others show their thumbnail. Closing: the ✕, Escape, or the phone's back button.
//
// Embedded players catch touches on the video itself, so the swipe happens on the info panel and
// the empty space around the video; the arrows on the right always work.

import { useEffect, useRef, useState } from 'react';
import { TrustMark, VideoPoster, ytThumb } from './ProductBits';
import { CloseIcon } from './Icons';
import { TAG_LABEL, ageOf, clock, statsLine } from '@/lib/videos/display';
import type { Video } from '@/lib/types';

function Player({ v, start }: { v: Video; start: number }) {
  if (v.platform === 'TikTok' && v.videoId) {
    return (
      <div className="relative aspect-[9/16] h-full max-h-full max-w-full">
        <iframe
          className="absolute inset-0 h-full w-full"
          src={`https://www.tiktok.com/player/v1/${v.videoId}?autoplay=1&muted=1&rel=0&description=0&music_info=0`}
          title={v.title}
          allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
          allowFullScreen
        />
      </div>
    );
  }
  if (v.platform === 'YouTube' && v.videoId) {
    return (
      <div className="relative aspect-video w-full max-w-[min(100%,calc((100dvh-260px)*16/9))]">
        <iframe
          className="absolute inset-0 h-full w-full"
          src={`https://www.youtube-nocookie.com/embed/${v.videoId}?autoplay=1&mute=1&playsinline=1&rel=0&modestbranding=1${start ? `&start=${start}` : ''}`}
          title={v.title}
          allow="autoplay; encrypted-media; picture-in-picture"
          allowFullScreen
        />
      </div>
    );
  }
  return null;
}

export function VideoFeed({ videos, start, onClose }: { videos: Video[]; start: number; onClose: () => void }) {
  const [active, setActive] = useState(start);
  // Where each YouTube video starts: its start point (this product's part), or a chapter you tapped.
  const [from, setFrom] = useState<Record<string, number>>({});
  const startOf = (v: Video) => from[v.url] ?? v.startSec ?? 0;
  const box = useRef<HTMLDivElement>(null);
  const slides = useRef<(HTMLElement | null)[]>([]);
  const closeBtn = useRef<HTMLButtonElement>(null);
  const now = new Date();

  const go = (i: number) => slides.current[Math.max(0, Math.min(videos.length - 1, i))]?.scrollIntoView({ behavior: 'smooth' });

  // Open at the tapped video; lock the page behind; the phone's back button closes the feed.
  useEffect(() => {
    slides.current[start]?.scrollIntoView();
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeBtn.current?.focus();
    history.pushState({ glowcheckFeed: true }, '');
    const onPop = () => onClose();
    window.addEventListener('popstate', onPop);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('popstate', onPop);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Which video is on screen.
  useEffect(() => {
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) if (e.isIntersecting) setActive(Number((e.target as HTMLElement).dataset.i));
      },
      { root: box.current, threshold: 0.6 },
    );
    slides.current.forEach((s) => s && io.observe(s));
    return () => io.disconnect();
  }, [videos.length]);

  // Keyboard: arrows / j k to move, Escape to close.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
      if (e.key === 'ArrowDown' || e.key === 'j') (e.preventDefault(), go(active + 1));
      if (e.key === 'ArrowUp' || e.key === 'k') (e.preventDefault(), go(active - 1));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  // Leaving through the ✕ or Escape also takes back the history entry added on open.
  const close = () => {
    if (history.state?.glowcheckFeed) history.back();
    else onClose();
  };

  return (
    <div role="dialog" aria-modal="true" aria-label="Videos" className="fixed inset-0 z-[60] bg-black text-white">
      <div ref={box} className="no-scrollbar h-[100dvh] snap-y snap-mandatory overflow-y-scroll overscroll-contain">
        {videos.map((v, i) => {
          const on = i === active;
          const near = Math.abs(i - active) <= 1;
          const bits = [v.type === 'review' ? 'Review' : 'How-to', ...(v.tags ?? []).map((t) => TAG_LABEL[t])];
          return (
            <section
              key={v.url}
              ref={(el) => {
                slides.current[i] = el;
              }}
              data-i={i}
              aria-label={`${i + 1} of ${videos.length}: ${v.title}`}
              className="relative flex h-[100dvh] snap-start snap-always flex-col"
            >
              {/* blurred thumbnail behind, so letterboxed YouTube videos don't sit in a black void */}
              {near && ytThumb(v) && (
                // eslint-disable-next-line @next/next/no-img-element
                <img aria-hidden src={ytThumb(v)!} alt="" className="absolute inset-0 h-full w-full scale-110 object-cover opacity-30 blur-2xl" />
              )}

              {/* the video */}
              <div className="relative flex min-h-0 flex-1 items-center justify-center px-0 pb-2 pt-14">
                {on ? (
                  // keyed by the start time: tapping a chapter reloads the player there
                  <Player key={`${v.url}@${startOf(v)}`} v={v} start={startOf(v)} />
                ) : (
                  <div className={`relative overflow-hidden ${v.platform === 'TikTok' ? 'aspect-[9/16] h-full max-h-full' : 'aspect-video w-full'}`}>
                    {near && <VideoPoster v={v} />}
                  </div>
                )}
              </div>

              {/* about this video: swipe here */}
              <div className="relative max-h-[40dvh] overflow-y-auto bg-gradient-to-t from-black via-black/95 to-black/70 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3">
                <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#C9B8FF]">{bits.join(' · ')}</p>
                <p className="mt-1 line-clamp-2 font-display text-[18px] font-bold leading-snug">{v.title}</p>
                <p className="mt-1 text-[13px] text-[#BDBDBD]">
                  {v.channelUrl ? (
                    <a href={v.channelUrl} target="_blank" rel="noopener noreferrer" className="font-semibold text-white">
                      {v.creator}
                    </a>
                  ) : (
                    <span className="font-semibold text-white">{v.creator}</span>
                  )}
                  {' · '}
                  {v.platform}
                  {ageOf(v.publishedAt, now) && <> · {ageOf(v.publishedAt, now)}</>}
                </p>
                {statsLine(v, now) && <p className="text-[13px] text-[#BDBDBD]">{statsLine(v, now)}</p>}
                {v.startSec !== undefined && (
                  <p className="mt-1 text-[13px] font-semibold text-[#9FE0B5]">Starts at {clock(v.startSec) ?? '0:00'}, where this product comes up.</p>
                )}
                {v.chapters && v.chapters.length > 1 && (
                  <div className="no-scrollbar -mx-4 mt-2 flex gap-1.5 overflow-x-auto px-4" role="group" aria-label="Jump to a part">
                    {v.chapters.map((ch, ci) => {
                      const next = v.chapters![ci + 1]?.t ?? Infinity;
                      const here = startOf(v) >= ch.t && startOf(v) < next;
                      return (
                        <button
                          key={ch.t}
                          type="button"
                          onClick={() => setFrom({ ...from, [v.url]: ch.t })}
                          aria-pressed={here}
                          className={`shrink-0 rounded-full border px-2.5 py-1 text-[12px] font-semibold ${here ? 'border-white bg-white text-night' : 'border-white/30 text-white hover:border-white/60'}`}
                        >
                          <span className="tabular-nums opacity-70">{clock(ch.t) ?? '0:00'}</span> {ch.label.length > 28 ? `${ch.label.slice(0, 27)}…` : ch.label}
                        </button>
                      );
                    })}
                  </div>
                )}
                <div className="mt-2 flex items-start gap-2">
                  <span className="shrink-0 whitespace-nowrap">
                    <TrustMark sponsored={v.sponsored} light />
                  </span>
                  <p className="text-xs leading-snug text-[#A9A9A9]">
                    {v.sponsorReason}
                    {v.affiliate && ' Has affiliate links.'}{' '}
                    <a href={v.url} target="_blank" rel="noopener noreferrer" className="text-white underline">
                      Open on {v.platform}
                    </a>
                  </p>
                </div>
              </div>
            </section>
          );
        })}
      </div>

      {/* top bar */}
      <div className="pointer-events-none absolute inset-x-0 top-0 flex items-center justify-between bg-gradient-to-b from-black/80 to-transparent px-3 pb-6 pt-[max(0.5rem,env(safe-area-inset-top))]">
        <button ref={closeBtn} type="button" onClick={close} aria-label="Close videos" className="pointer-events-auto flex h-11 w-11 items-center justify-center rounded-full bg-white/10 backdrop-blur hover:bg-white/20">
          <CloseIcon />
        </button>
        <span className="rounded-full bg-black/50 px-3 py-1 text-[13px] font-semibold tabular-nums">
          {active + 1} / {videos.length}
        </span>
      </div>

      {/* up / down */}
      <div className="absolute right-3 top-1/2 flex -translate-y-1/2 flex-col gap-2">
        <button type="button" onClick={() => go(active - 1)} disabled={active === 0} aria-label="Previous video" className="flex h-11 w-11 items-center justify-center rounded-full bg-white/15 text-lg backdrop-blur disabled:opacity-30">
          ↑
        </button>
        <button type="button" onClick={() => go(active + 1)} disabled={active === videos.length - 1} aria-label="Next video" className="flex h-11 w-11 items-center justify-center rounded-full bg-white/15 text-lg backdrop-blur disabled:opacity-30">
          ↓
        </button>
      </div>
    </div>
  );
}
