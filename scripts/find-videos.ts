// Finds review / how-to / expert videos for every product and writes the best, most varied ones
// into data/seed.json (then `npm run seed` puts them on the live site).
//
//   npm run videos                      find videos for every product (YouTube and/or TikTok, by the keys you have)
//   npm run videos -- --dry-run         show what it would pick; change nothing
//   npm run videos -- --only id1,id2    just these products
//   npm run videos -- --quick           one YouTube search per product instead of three (saves quota)
//   npm run videos -- --refresh         only re-read YouTube numbers for the videos already listed (cheap; run monthly)
//   npm run videos -- --no-search       re-apply the rules to the videos already listed, without new searches (~1 quota unit per product)
//   npm run videos -- --cached          reuse what the last run found (.cache/videos, kept 30 days) instead of searching again
//
// Keys (in .env.local):
//   YOUTUBE_API_KEY        Google Cloud → APIs & Services → enable "YouTube Data API v3" → Credentials → API key
//   TAVILY_API_KEY         https://tavily.com (for TikTok; free monthly credits, no card)
//   BRAVE_SEARCH_API_KEY   optional paid alternative for TikTok, used only if there's no Tavily key
//
// How videos are chosen: lib/videos/select.ts. Extra per-product checks: data/video-rules.json.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { namesProduct, rulesFor, selectVideos, type Candidate, type Picked, type Rules } from '../lib/videos/select';
import { YouTube } from '../lib/videos/youtube';
import { TavilyTikTokSearch, TikTokSearch } from '../lib/videos/tiktok';
import type { Product, Video } from '../lib/types';

for (const file of ['.env.local', '.env']) {
  if (!existsSync(file)) continue;
  for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
}

const args = process.argv.slice(2);
const flag = (f: string) => args.includes(f);
const value = (f: string) => (args.includes(f) ? args[args.indexOf(f) + 1] : undefined);
const dryRun = flag('--dry-run');
const refresh = flag('--refresh');
const quick = flag('--quick');
const noSearch = flag('--no-search');
const useCache = flag('--cached');
const CACHE = process.env.GLOWCHECK_CACHE_DIR ?? '.cache/videos'; // tests use a temp folder
const only = value('--only') ? new Set(value('--only')!.split(',')) : null;
const max = Number(value('--max') ?? 12);
const today = new Date().toISOString().slice(0, 10);

const SEED = process.env.GLOWCHECK_SEED_FILE ?? 'data/seed.json'; // tests use a copy
let text = readFileSync(SEED, 'utf8');
const { products } = JSON.parse(text) as { products: Product[] };
const ruleFile = JSON.parse(readFileSync('data/video-rules.json', 'utf8')) as Record<string, Rules> & { _brands?: Record<string, Rules> };
/** A product's hand-written rules: its own, plus its brand's (e.g. other accounts the brand posts under). */
const overridesFor = (p: Product): Rules => {
  const own = ruleFile[p.id] ?? {};
  const brand = ruleFile._brands?.[p.brand] ?? {};
  return { ...brand, ...own, brandAccounts: [...(brand.brandAccounts ?? []), ...(own.brandAccounts ?? [])] };
};

const ytKey = process.env.YOUTUBE_API_KEY;
const tavilyKey = process.env.TAVILY_API_KEY;
const braveKey = process.env.BRAVE_SEARCH_API_KEY;
// GLOWCHECK_*_BASE: only for tests (tests/videos.test.ts runs this script against a local mock).
const yt = ytKey ? new YouTube(ytKey, undefined, process.env.GLOWCHECK_YOUTUBE_BASE) : null;
const tt = refresh
  ? null
  : tavilyKey
    ? new TavilyTikTokSearch(tavilyKey, undefined, process.env.GLOWCHECK_TAVILY_BASE)
    : braveKey
      ? new TikTokSearch(braveKey, undefined, process.env.GLOWCHECK_BRAVE_BASE)
      : null;
if (!yt && !tt) {
  console.error('No video keys found. Add YOUTUBE_API_KEY (YouTube) and/or TAVILY_API_KEY (TikTok) to .env.local. See the top of scripts/find-videos.ts.');
  process.exit(1);
}
if (refresh && !yt) {
  console.error('--refresh needs YOUTUBE_API_KEY.');
  process.exit(1);
}

// ---- writing one product's videos back into seed.json, keeping the file's layout ----

const ORDER: (keyof Video)[] = ['platform', 'videoId', 'url', 'title', 'creator', 'type', 'sponsored', 'sponsorReason', 'affiliate', 'tags', 'thumbnail', 'channelUrl', 'publishedAt', 'durationSec', 'startSec', 'chapters', 'views', 'likes', 'comments', 'statsCheckedAt', 'source'];
function videoLine(v: Video): string {
  const o: Record<string, unknown> = {};
  for (const k of ORDER) if (v[k] !== undefined && !(Array.isArray(v[k]) && (v[k] as unknown[]).length === 0)) o[k] = v[k];
  return JSON.stringify(o);
}

/** Index of the bracket that closes the one at `open`, skipping strings. */
function closing(s: string, open: number): number {
  let depth = 0;
  let inStr = false;
  for (let i = open; i < s.length; i++) {
    const ch = s[i];
    if (inStr) {
      if (ch === '\\') i++;
      else if (ch === '"') inStr = false;
    } else if (ch === '"') inStr = true;
    else if (ch === '[' || ch === '{') depth++;
    else if (ch === ']' || ch === '}') {
      depth--;
      if (depth === 0) return i;
    }
  }
  throw new Error('unbalanced brackets in seed.json');
}

function setVideos(id: string, videos: Video[]) {
  const at = text.indexOf(`"id": ${JSON.stringify(id)}`);
  if (at < 0) throw new Error(`${id} not found in seed.json`);
  const next = text.indexOf('"id": "', at + 8);
  const key = text.indexOf('"videos": [', at);
  if (key < 0 || (next > 0 && key > next)) throw new Error(`${id}: no videos list found`);
  const open = key + '"videos": '.length;
  const end = closing(text, open);
  const body = videos.length ? `[\n${videos.map((v) => `        ${videoLine(v)}`).join(',\n')}\n      ]` : '[]';
  text = text.slice(0, open) + body + text.slice(end + 1);
}

// ---- candidates ----

const presetOf = (v: Video): Candidate['preset'] => ({ type: v.type, sponsored: v.sponsored, tags: v.tags, sponsorReason: v.sponsorReason });
/** Videos added by hand keep their labels. Ones this script found are judged again from fresh data each run. */
const handChecked = (v: Video) => !v.source || v.source === 'manual';

async function candidatesFor(p: Product): Promise<Candidate[]> {
  const file = `${CACHE}/${p.id}.json`;
  if (useCache && existsSync(file)) {
    const cached = JSON.parse(readFileSync(file, 'utf8')) as { fetchedAt: string; candidates: Candidate[] };
    // YouTube's rules: data kept from the API must be no older than 30 days.
    if ((Date.now() - new Date(cached.fetchedAt).getTime()) / 864e5 <= 30) return cached.candidates;
  }
  const out = await fetchCandidates(p);
  // Only a full search is worth keeping (a --no-search run only sees the videos already listed).
  if (!noSearch && yt) {
    mkdirSync(CACHE, { recursive: true });
    writeFileSync(file, JSON.stringify({ fetchedAt: new Date().toISOString(), candidates: out }));
  }
  return out;
}

async function fetchCandidates(p: Product): Promise<Candidate[]> {
  const out: Candidate[] = [];
  const existingYT = p.videos.filter((v) => v.platform === 'YouTube' && v.videoId);
  const name = `${p.brand} ${p.name}`;

  if (yt) {
    const queries = quick ? [`${name} review`] : [`${name} review`, `${name} dermatologist`, `${name} how to use`];
    const ids = new Set(existingYT.map((v) => v.videoId!));
    if (!noSearch) for (const q of queries) for (const id of await yt.search(q)) ids.add(id);
    const found = await yt.details([...ids]);
    // Channel descriptions only for videos that could make the list (saves quota).
    const rules = rulesFor(p, products, overridesFor(p));
    const keep = found.filter((c) => existingYT.some((v) => v.videoId === c.videoId) || namesProduct(c.title, p, rules));
    const about = await yt.channelAbout(keep.map((c) => c.creatorId));
    for (const c of keep) {
      const was = existingYT.find((v) => v.videoId === c.videoId);
      // YouTube descriptions can be re-read, so every YouTube video (even one added by hand) is judged
      // from its current description: "not sponsored" only if the creator says so there.
      out.push({ ...c, channelAbout: about[c.creatorId], addedByHand: !!was && handChecked(was) });
    }
  } else {
    // No YouTube key: keep the YouTube videos already listed, as they are.
    for (const v of existingYT) out.push(fromExisting(v));
  }

  // TikTok: the ones already listed (checked by hand), then new ones from search.
  for (const v of p.videos.filter((x) => x.platform === 'TikTok' && x.videoId)) out.push(fromExisting(v));
  if (tt && !noSearch) {
    // TikTok comes first on the page, so look for it four ways (4 Tavily credits per product).
    const queries = [`"${p.brand}" "${p.name}" review`, `${name}`, `${name} honest review`, `${name} dermatologist`];
    // Plus one search per alias ("Black Girl Sunscreen SPF 30"), when people call it something shorter.
    for (const a of overridesFor(p).aliases ?? []) queries.push(`${a} review`);
    for (const q of queries) out.push(...(await tt.search(q)));
  }
  return out;
}

function fromExisting(v: Video): Candidate {
  const handle = v.creator.replace(/^@/, '');
  return {
    platform: v.platform === 'TikTok' ? 'TikTok' : 'YouTube',
    videoId: v.videoId!,
    url: v.url,
    title: v.title,
    description: '',
    creator: v.creator,
    creatorId: handle,
    channelUrl: v.channelUrl,
    thumbnail: v.thumbnail,
    publishedAt: v.publishedAt,
    durationSec: v.durationSec,
    chapters: v.chapters,
    views: v.views ?? null,
    likes: v.likes ?? null,
    comments: v.comments ?? null,
    // Hand-checked videos had their full caption read: rank them like a top search result.
    searchRank: handChecked(v) ? 1 : 6,
    // Hand-checked videos keep their labels; ones found by search are judged again from scratch,
    // except YouTube videos when there's no YouTube key this run (their descriptions can't be re-read,
    // so their last full check stands).
    preset: handChecked(v) || (v.platform === 'YouTube' && !yt) ? presetOf(v) : undefined,
    addedByHand: handChecked(v), // keep where it came from: hand-added stays "manual", found ones keep their source
  };
}

// ---- refresh: YouTube's rule is to re-read stored numbers within 30 days ----

async function refreshOne(p: Product): Promise<Video[]> {
  const ids = p.videos.filter((v) => v.platform === 'YouTube' && v.videoId).map((v) => v.videoId!);
  const now = new Map((await yt!.details(ids)).map((c) => [c.videoId, c]));
  return p.videos.flatMap((v) => {
    if (v.platform !== 'YouTube') return [v];
    const c = now.get(v.videoId!);
    if (!c) return []; // removed, made private or no longer embeddable: drop it
    return [{ ...v, title: c.title, thumbnail: c.thumbnail, views: c.views, likes: c.likes, comments: c.comments, statsCheckedAt: today }];
  });
}

// ---- run ----

async function main() {
  const fmt = (n?: number | null) => (n == null ? '–' : n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${Math.round(n / 1e3)}K` : String(n));
  let failed = 0;
  for (const p of products) {
    if (only && !only.has(p.id)) continue;
    try {
      let videos: Video[];
      if (refresh) {
        videos = await refreshOne(p);
        console.log(`↻ ${p.brand} ${p.name}: ${videos.length} videos, numbers updated`);
      } else {
        const picks: Picked[] = selectVideos(await candidatesFor(p), p, rulesFor(p, products, overridesFor(p)), { max, checkedAt: today });
        console.log(`\n${p.brand} ${p.name}: ${picks.length} videos`);
        for (const v of picks) {
          const s = v.sponsored === true ? 'sponsored' : v.sponsored === false ? 'not sponsored' : 'not checked';
          console.log(`  ${v.score.toFixed(1).padStart(5)}  ${v.platform.padEnd(7)} ${v.type.padEnd(6)} ${fmt(v.likes).padStart(5)}♥ ${s.padEnd(13)} ${(v.tags ?? []).join(',').padEnd(18)} ${v.creator} · ${v.title.slice(0, 70)}`);
        }
        videos = picks.map(({ score: _score, ...v }) => v);
      }
      if (!dryRun) setVideos(p.id, videos);
    } catch (e) {
      failed++;
      console.error(`✗ ${p.brand} ${p.name}: ${(e as Error).message}`);
      if (/quota/i.test((e as Error).message)) break;
    }
  }

  if (!dryRun) {
    JSON.parse(text); // never write broken JSON
    writeFileSync(SEED, text);
  }
  console.log(`\n${dryRun ? 'Dry run: nothing written.' : `Saved ${SEED}.`}${yt ? ` YouTube quota used: ${yt.units} of 10,000 a day.` : ''}${tt ? ` TikTok searches: ${tt.calls}.` : ''}`);
  if (!dryRun) console.log('Next: look over the picks on the site (npm run dev), then `npm run seed` to put them live.');
  process.exit(failed ? 1 : 0);
}

main().catch((e) => {
  console.error(`✗ ${(e as Error).message}`);
  process.exit(1);
});
