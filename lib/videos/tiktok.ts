// TikTok videos, found through a web search API limited to tiktok.com:
//   - Tavily (TAVILY_API_KEY): free monthly allowance, no card needed. The default.
//   - Brave Search (BRAVE_SEARCH_API_KEY): paid; used only if there's no Tavily key.
//
// Why a search API: TikTok has no public search API for commercial apps (its Research API is only
// for non-profit academic research), and its embed endpoints no longer return captions. A web search
// limited to tiktok.com gives each video's link and caption, which is all we need: the caption tells
// us whether it names the product and whether it's sponsored, and the video plays in TikTok's own
// embed player. Like counts aren't available this way, so TikTok videos are ranked by relevance.

import { genericTitle, type Candidate } from './select';

type Fetch = (url: string, init?: { method?: string; headers?: Record<string, string>; body?: string }) => Promise<{ ok: boolean; status: number; json: () => Promise<any> }>;

/** The part both search APIs share: links + captions in, TikTok candidates out (only real video links, no repeats). */
export function tiktokCandidates(results: { url?: string; title?: string; caption?: string }[]): Candidate[] {
  const out: Candidate[] = [];
  const seen = new Set<string>();
  results.forEach((r, rank) => {
    const m = String(r.url ?? '').match(VIDEO_URL);
    if (!m || seen.has(m[2])) return;
    seen.add(m[2]);
    const title = cleanCaption(String(r.title ?? ''));
    const caption = cleanCaption(String(r.caption ?? ''));
    out.push({
      platform: 'TikTok',
      videoId: m[2],
      url: `https://www.tiktok.com/@${m[1]}/video/${m[2]}`,
      // TikTok's own page titles are sometimes empty ("TikTok - Make Your Day"): use the caption then.
      title: title && !genericTitle(title) ? title : caption.slice(0, 120),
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

const API = 'https://api.search.brave.com/res/v1/web/search';
const VIDEO_URL = /^https?:\/\/(?:www\.|m\.)?tiktok\.com\/@([A-Za-z0-9._]+)\/video\/(\d{8,25})/;

/** "Caption … | TikTok" or "TikTok video from Name (@handle): "caption"" → the caption. */
export function cleanCaption(s: string): string {
  // Some results come as several lines ("Title: name on TikTok" / "Image 1: …" / the caption):
  // keep the first line that says something.
  const lines = s
    .split(/\r?\n/)
    .map((l) => l.replace(/^\s*(title|image \d+|description)\s*:\s*/i, '').trim())
    .filter((l) => l && !genericTitle(l.replace(/\s*\|\s*TikTok.*$/i, '')));
  return (lines[0] ?? '')
    .replace(/<\/?strong>/g, '')
    .replace(/\s*(\.\.\.|…)?\s*[|-]\s*TikTok\b.*$/i, '')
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
    return tiktokCandidates(results.map((r) => ({ url: r.url, title: r.title, caption: r.description })));
  }
}

/** Tavily Search (https://tavily.com): free monthly credits, no card. One basic search = 1 credit. */
export class TavilyTikTokSearch {
  calls = 0;
  constructor(
    private key: string,
    private fetcher: Fetch = fetch as unknown as Fetch,
    private base = 'https://api.tavily.com/search', // tests point this at a local mock
  ) {}

  /** TikTok videos for a search, best first. */
  async search(query: string, count = 20): Promise<Candidate[]> {
    const res = await this.fetcher(this.base, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${this.key}` },
      body: JSON.stringify({ query, search_depth: 'basic', max_results: Math.min(count, 20), include_domains: ['tiktok.com'] }),
    });
    this.calls++;
    const body = await res.json();
    if (!res.ok) throw new Error(`Tavily: ${body?.detail?.error ?? body?.error ?? body?.message ?? res.status}`);
    return tiktokCandidates((body.results ?? []).map((r: any) => ({ url: r.url, title: r.title, caption: r.content })));
  }
}

