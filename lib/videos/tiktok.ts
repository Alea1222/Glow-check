// TikTok videos, found through the Brave Search API (needs BRAVE_SEARCH_API_KEY).
//
// Why a search API: TikTok has no public search API for commercial apps (its Research API is only
// for non-profit academic research), and its embed endpoints no longer return captions. A web search
// limited to tiktok.com gives each video's link and caption, which is all we need: the caption tells
// us whether it names the product and whether it's sponsored, and the video plays in TikTok's own
// embed player. Like counts aren't available this way, so TikTok videos are ranked by relevance.

import type { Candidate } from './select';

type Fetch = (url: string, init?: { headers?: Record<string, string> }) => Promise<{ ok: boolean; status: number; json: () => Promise<any> }>;

const API = 'https://api.search.brave.com/res/v1/web/search';
const VIDEO_URL = /^https?:\/\/(?:www\.|m\.)?tiktok\.com\/@([A-Za-z0-9._]+)\/video\/(\d{8,25})/;

/** "Caption … | TikTok" or "TikTok video from Name (@handle): "caption"" → the caption. */
export function cleanCaption(s: string): string {
  return s
    .replace(/<\/?strong>/g, '')
    .replace(/\s*\|\s*TikTok\s*$/i, '')
    .replace(/^TikTok video from [^:]+:\s*/i, '')
    .replace(/^["“]|["”]\.?$/g, '')
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .trim();
}

export class TikTokSearch {
  calls = 0;
  constructor(
    private key: string,
    private fetcher: Fetch = fetch as unknown as Fetch,
    private base = API, // tests point this at a local mock
  ) {}

  /** TikTok videos for a search, best first. */
  async search(query: string, count = 20): Promise<Candidate[]> {
    const q = new URLSearchParams({ q: `site:tiktok.com ${query}`, count: String(count), country: 'us', search_lang: 'en', safesearch: 'moderate' });
    const res = await this.fetcher(`${this.base}?${q}`, { headers: { Accept: 'application/json', 'X-Subscription-Token': this.key } });
    this.calls++;
    const body = await res.json();
    if (!res.ok) throw new Error(`Brave Search: ${body?.error?.detail ?? body?.message ?? res.status}`);
    const results: any[] = [...(body.web?.results ?? []), ...(body.videos?.results ?? [])];
    const out: Candidate[] = [];
    const seen = new Set<string>();
    results.forEach((r, rank) => {
      const m = String(r.url ?? '').match(VIDEO_URL);
      if (!m || seen.has(m[2])) return;
      seen.add(m[2]);
      const title = cleanCaption(String(r.title ?? ''));
      const caption = cleanCaption(String(r.description ?? ''));
      out.push({
        platform: 'TikTok',
        videoId: m[2],
        url: `https://www.tiktok.com/@${m[1]}/video/${m[2]}`,
        title: title || caption.slice(0, 120),
        description: caption,
        creator: `@${m[1]}`,
        creatorId: m[1],
        channelUrl: `https://www.tiktok.com/@${m[1]}`,
        searchRank: rank,
        views: null,
        likes: null,
        comments: null,
      });
    });
    return out;
  }
}
