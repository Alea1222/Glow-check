'use client';

// The product page's video section: filters, a player, and the list of videos.
// Each video shows who made it, how many people liked it (YouTube, when the numbers are fresh),
// and why it's marked sponsored / not sponsored / not checked.

import { useMemo, useRef, useState } from 'react';
import { TrustMark, VideoPoster } from './ProductBits';
import { PlayIcon } from './Icons';
import { FILTERS, TAG_LABEL, ageOf, clock, statsLine, type VideoFilter } from '@/lib/videos/display';
import type { Video } from '@/lib/types';

const SHOW = 5; // rows before "Show all"

function Kind({ v }: { v: Video }) {
  const bits = [v.type === 'review' ? 'Review' : 'How-to', ...(v.tags ?? []).map((t) => TAG_LABEL[t])];
  return (
    <p className="text-[11px] font-bold uppercase tracking-[0.08em]">
      {bits.map((b, i) => (
        <span key={b} className={b === 'Critical' ? 'text-[#FFB4A8]' : b === 'Expert' ? 'text-[#9FE0B5]' : b === 'How-to' ? 'text-[#9FE0B5]' : 'text-[#C9B8FF]'}>
          {i > 0 && <span className="text-white/30"> · </span>}
          {b}
        </span>
      ))}
    </p>
  );
}

/** A small text mark for list rows: same three states as TrustMark. */
function SmallTrust({ v }: { v: Video }) {
  if (v.sponsored === true) return <span className="font-semibold text-[#FFC98A]">Sponsored</span>;
  if (v.sponsored === false) return <span className="font-semibold text-[#B9AAFF]">Not sponsored</span>;
  return <span className="text-white/50">Not checked</span>;
}

export function VideoBrowser({ videos, hideSponsored, onShowSponsored }: { videos: Video[]; hideSponsored: boolean; onShowSponsored: () => void }) {
  const [filter, setFilter] = useState<VideoFilter>('all');
  const [sel, setSel] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);
  const [all, setAll] = useState(false);
  const player = useRef<HTMLDivElement>(null);

  const visible = useMemo(() => videos.filter((v) => !(hideSponsored && v.sponsored === true)), [videos, hideSponsored]);
  const hidden = videos.length - visible.length;
  // Only filters that have videos, and the platform ones only when both platforms are there.
  const both = visible.some((v) => v.platform === 'YouTube') && visible.some((v) => v.platform === 'TikTok');
  const filters = FILTERS.map((f) => ({ ...f, n: visible.filter(f.test).length })).filter(
    (f) => f.key === 'all' || (f.n > 0 && f.n < visible.length && (both || (f.key !== 'YouTube' && f.key !== 'TikTok'))),
  );
  const list = visible.filter(FILTERS.find((f) => f.key === filter)!.test);
  const current = list.find((v) => v.url === sel) ?? list[0];
  const rows = all ? list : list.slice(0, SHOW);
  const now = new Date();

  const play = (v: Video) => {
    setSel(v.url);
    setPlaying(true);
    // On phones the list is below the player: bring the player into view.
    player.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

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
              onClick={() => {
                setFilter(f.key);
                setSel(null);
                setPlaying(false);
                setAll(false);
              }}
              className={`h-8 shrink-0 rounded-full border px-3 text-[13px] font-semibold ${filter === f.key ? 'border-white bg-white text-night' : 'border-[#444] text-white hover:border-[#777]'}`}
            >
              {f.label} <span className={filter === f.key ? 'text-night/60' : 'text-white/50'}>{f.n}</span>
            </button>
          ))}
        </div>
      )}

      {current ? (
        <>
          {/* player */}
          <div ref={player} className="scroll-mt-14">
            <div className={`relative w-full bg-black ${playing && current.platform === 'TikTok' ? 'mx-auto aspect-[9/16] max-h-[640px] max-w-[360px]' : 'aspect-video'}`}>
              {playing && current.platform === 'YouTube' && current.videoId ? (
                <iframe
                  key={current.url}
                  className="absolute inset-0 h-full w-full"
                  src={`https://www.youtube-nocookie.com/embed/${current.videoId}?autoplay=1&rel=0`}
                  title={current.title}
                  allow="autoplay; encrypted-media; picture-in-picture"
                  allowFullScreen
                />
              ) : playing && current.platform === 'TikTok' && current.videoId ? (
                // TikTok's official embed player.
                <iframe
                  key={current.url}
                  className="absolute inset-0 h-full w-full"
                  src={`https://www.tiktok.com/player/v1/${current.videoId}?autoplay=1&rel=0&description=1`}
                  title={current.title}
                  allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
                  allowFullScreen
                />
              ) : (
                <button type="button" onClick={() => setPlaying(true)} aria-label={`Play: ${current.title}`} className="group absolute inset-0 h-full w-full">
                  <VideoPoster v={current} />
                  <span aria-hidden className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-black/20" />
                  <span className="absolute inset-0 flex items-center justify-center">
                    <span className="flex h-16 w-16 items-center justify-center rounded-full bg-white/95 text-night transition-transform group-hover:scale-105">
                      <PlayIcon size={26} />
                    </span>
                  </span>
                  <span className="absolute left-3 top-3">
                    <TrustMark sponsored={current.sponsored} light />
                  </span>
                  <span className="absolute right-3 top-3 rounded bg-black/70 px-1.5 py-0.5 text-[11px] font-bold">{current.platform}</span>
                  {clock(current.durationSec) && <span className="absolute bottom-3 right-3 rounded bg-black/75 px-1.5 py-0.5 text-[11px] font-bold">{clock(current.durationSec)}</span>}
                </button>
              )}
            </div>
          </div>

          {/* about this video */}
          <div className="px-4 pt-3">
            <Kind v={current} />
            <p className="mt-1 font-display text-lg font-bold leading-snug">{current.title}</p>
            <p className="mt-1 text-[13px] text-[#BDBDBD]">
              {current.channelUrl ? (
                <a href={current.channelUrl} target="_blank" rel="noopener noreferrer" className="font-semibold text-white underline-offset-2 hover:underline">
                  {current.creator}
                </a>
              ) : (
                <span className="font-semibold text-white">{current.creator}</span>
              )}
              {' · '}
              {current.platform}
              {ageOf(current.publishedAt, now) && <> · {ageOf(current.publishedAt, now)}</>}
            </p>
            {statsLine(current, now) && <p className="mt-0.5 text-[13px] text-[#BDBDBD]">{statsLine(current, now)}</p>}
            <p className="mt-2 text-xs leading-relaxed text-[#A9A9A9]">
              {current.sponsorReason ?? (current.sponsored === null ? 'No sponsorship statement found, so we can’t say either way.' : '')}
              {current.affiliate && ' The creator earns from links in the description.'}{' '}
              <a href={current.url} target="_blank" rel="noopener noreferrer" className="text-white underline">
                Open on {current.platform}
              </a>
            </p>
          </div>

          {/* more videos */}
          {list.length > 1 && (
            <ul className="mt-4 flex flex-col gap-1 px-2 pb-2">
              {rows.map((v) => {
                const on = v.url === current.url;
                return (
                  <li key={v.url}>
                    <button
                      type="button"
                      onClick={() => play(v)}
                      aria-current={on ? 'true' : undefined}
                      className={`flex w-full items-start gap-3 rounded-lg p-2 text-left transition-colors ${on ? 'bg-white/10' : 'hover:bg-white/5'}`}
                    >
                      <span className="relative aspect-video w-[120px] shrink-0 overflow-hidden rounded-md bg-[#222]">
                        <VideoPoster v={v} compact />
                        {clock(v.durationSec) && <span className="absolute bottom-1 right-1 rounded-sm bg-black/80 px-1 text-[10px] font-bold">{clock(v.durationSec)}</span>}
                        {on && <span className="absolute inset-0 flex items-center justify-center bg-black/40 text-[11px] font-bold">Now playing</span>}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="line-clamp-2 text-[14px] font-semibold leading-snug">{v.title}</span>
                        <span className="mt-0.5 block truncate text-[12px] text-[#BDBDBD]">
                          {v.creator} · {v.platform}
                        </span>
                        <span className="mt-0.5 block text-[12px]">
                          <SmallTrust v={v} />
                          {statsLine(v, now) && <span className="text-white/50"> · {statsLine(v, now)!.split(' · ')[0]}</span>}
                          {v.tags?.includes('expert') && <span className="text-[#9FE0B5]"> · Expert</span>}
                          {v.tags?.includes('critical') && <span className="text-[#FFB4A8]"> · Critical</span>}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          {list.length > SHOW && (
            <div className="px-4 pb-3">
              <button type="button" onClick={() => setAll(!all)} className="h-10 w-full rounded-full border border-[#555] text-sm font-bold hover:border-white">
                {all ? 'Show fewer' : `Show all ${list.length} videos`}
              </button>
            </div>
          )}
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
    </div>
  );
}
