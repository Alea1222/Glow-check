// YouTube Data API v3 (official). Needs YOUTUBE_API_KEY.
// Quota: search costs 100 units, video/channel details 1 unit per 50 ids; the free daily quota is 10,000.
// YouTube's API rules: show videos in YouTube's own player (we do), and refresh stored numbers
// (views, likes, comments) at least every 30 days (`npm run videos -- --refresh`).

import type { Candidate } from './select';

type Fetch = (url: string, init?: { headers?: Record<string, string> }) => Promise<{ ok: boolean; status: number; json: () => Promise<any> }>;

const API = 'https://www.googleapis.com/youtube/v3';

/** "PT1H2M3S" → 3723 */
export function isoDuration(s: string | undefined): number | undefined {
  const m = s?.match(/^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/);
  if (!m) return undefined;
  const [, d, h, mi, se] = m.map((x) => Number(x ?? 0));
  return d * 86400 + h * 3600 + mi * 60 + se;
}

const num = (x: unknown) => (x === undefined || x === null ? null : Number(x));

export class YouTube {
  units = 0; // quota used by this run
  constructor(
    private key: string,
    private fetcher: Fetch = fetch as unknown as Fetch,
    private base = API, // tests point this at a local mock
  ) {}

  private async get(path: string, params: Record<string, string>, cost: number) {
    const q = new URLSearchParams({ ...params, key: this.key });
    const res = await this.fetcher(`${this.base}/${path}?${q}`);
    this.units += cost;
    const body = await res.json();
    if (!res.ok) {
      const reason = body?.error?.errors?.[0]?.reason ?? body?.error?.status ?? res.status;
      throw new Error(`YouTube API ${path}: ${reason}${reason === 'quotaExceeded' ? ' (daily quota used up; try again tomorrow)' : ''}`);
    }
    return body;
  }

  /** Video ids for a search, most relevant first. Embeddable videos only. */
  async search(query: string, max = 25): Promise<string[]> {
    const body = await this.get(
      'search',
      { part: 'id', type: 'video', q: query, maxResults: String(max), relevanceLanguage: 'en', regionCode: 'US', safeSearch: 'moderate', videoEmbeddable: 'true' },
      100,
    );
    return (body.items ?? []).map((i: any) => i.id?.videoId).filter(Boolean);
  }

  /** Full details for up to any number of videos, as candidates. Private, unembeddable and live videos are dropped. */
  async details(ids: string[]): Promise<Candidate[]> {
    const out: Candidate[] = [];
    for (let i = 0; i < ids.length; i += 50) {
      const body = await this.get('videos', { part: 'snippet,statistics,contentDetails,status,paidProductPlacementDetails', id: ids.slice(i, i + 50).join(','), maxResults: '50' }, 1);
      for (const v of body.items ?? []) {
        const sn = v.snippet ?? {};
        if (v.status?.privacyStatus !== 'public' || v.status?.embeddable === false) continue;
        if (sn.liveBroadcastContent && sn.liveBroadcastContent !== 'none') continue;
        const lang = sn.defaultAudioLanguage ?? sn.defaultLanguage;
        if (lang && !String(lang).toLowerCase().startsWith('en')) continue;
        out.push({
          platform: 'YouTube',
          videoId: v.id,
          url: `https://www.youtube.com/watch?v=${v.id}`,
          title: sn.title ?? '',
          description: sn.description ?? '',
          creator: sn.channelTitle ?? '',
          creatorId: sn.channelId ?? '',
          channelUrl: sn.channelId ? `https://www.youtube.com/channel/${sn.channelId}` : undefined,
          thumbnail: sn.thumbnails?.medium?.url ?? sn.thumbnails?.high?.url ?? sn.thumbnails?.default?.url,
          publishedAt: sn.publishedAt?.slice(0, 10),
          durationSec: isoDuration(v.contentDetails?.duration),
          views: num(v.statistics?.viewCount),
          likes: num(v.statistics?.likeCount), // null when the creator hides likes
          comments: num(v.statistics?.commentCount),
          paidPromotion: v.paidProductPlacementDetails?.hasPaidProductPlacement === true,
        });
      }
    }
    return out;
  }

  /** Each channel's own description, used to recognise dermatologists, chemists and estheticians. */
  async channelAbout(channelIds: string[]): Promise<Record<string, string>> {
    const out: Record<string, string> = {};
    const ids = [...new Set(channelIds.filter(Boolean))];
    for (let i = 0; i < ids.length; i += 50) {
      const body = await this.get('channels', { part: 'snippet', id: ids.slice(i, i + 50).join(','), maxResults: '50' }, 1);
      for (const c of body.items ?? []) out[c.id] = `${c.snippet?.title ?? ''} ${c.snippet?.description ?? ''}`;
    }
    return out;
  }
}
