// Small helpers for showing videos (components/VideoBrowser.tsx). Pure functions (tests/videos.test.ts).

import type { Video, VideoTag } from '../types';

/** 1234 → "1.2K", 2500000 → "2.5M". */
export function compact(n: number): string {
  if (n >= 1e6) return `${(n / 1e6).toFixed(n >= 1e7 ? 0 : 1).replace(/\.0$/, '')}M`;
  if (n >= 1e3) return `${(n / 1e3).toFixed(n >= 1e4 ? 0 : 1).replace(/\.0$/, '')}K`;
  return String(n);
}

/** "2026-11-01" → "3 wk ago" / "5 mo ago" / "2 yr ago". */
export function ageOf(date: string | undefined, now = new Date()): string | null {
  if (!date) return null;
  const days = Math.floor((now.getTime() - new Date(`${date.slice(0, 10)}T00:00:00Z`).getTime()) / 864e5);
  if (Number.isNaN(days) || days < 0) return null;
  if (days < 14) return days <= 1 ? 'this week' : `${days} days ago`;
  if (days < 60) return `${Math.round(days / 7)} wk ago`;
  if (days < 365) return `${Math.round(days / 30)} mo ago`;
  return `${Math.floor(days / 365)} yr ago`;
}

/** 545 → "9:05", 3723 → "1:02:03". */
export function clock(sec: number | undefined): string | null {
  if (sec === undefined || sec <= 0) return null;
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = String(sec % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
}

/**
 * Likes / comments / views to show, or none. YouTube's API rules don't allow showing numbers older
 * than 30 days, so stale ones are hidden until `npm run videos -- --refresh` reads them again.
 */
export function statsLine(v: Video, now = new Date()): string | null {
  if (v.platform === 'YouTube') {
    if (!v.statsCheckedAt) return null;
    const age = (now.getTime() - new Date(`${v.statsCheckedAt}T00:00:00Z`).getTime()) / 864e5;
    if (age > 30) return null;
  }
  const parts = [
    v.likes != null && `${compact(v.likes)} likes`,
    v.comments != null && `${compact(v.comments)} comments`,
    v.views != null && `${compact(v.views)} views`,
  ].filter(Boolean);
  return parts.length ? parts.join(' · ') : null;
}

export const TAG_LABEL: Record<VideoTag, string> = { expert: 'Expert', critical: 'Critical', comparison: 'Comparison', 'long-term': 'Long-term', brand: 'Brand video' };

export type VideoFilter = 'all' | 'review' | 'howto' | 'expert' | 'critical' | 'comparison' | 'YouTube' | 'TikTok';

export const FILTERS: { key: VideoFilter; label: string; test: (v: Video) => boolean }[] = [
  { key: 'all', label: 'All', test: () => true },
  { key: 'review', label: 'Reviews', test: (v) => v.type === 'review' },
  { key: 'howto', label: 'How-to', test: (v) => v.type === 'howto' },
  { key: 'expert', label: 'Experts', test: (v) => !!v.tags?.includes('expert') },
  { key: 'critical', label: 'Critical', test: (v) => !!v.tags?.includes('critical') },
  { key: 'comparison', label: 'Comparisons', test: (v) => !!v.tags?.includes('comparison') },
  { key: 'YouTube', label: 'YouTube', test: (v) => v.platform === 'YouTube' },
  { key: 'TikTok', label: 'TikTok', test: (v) => v.platform === 'TikTok' },
];
