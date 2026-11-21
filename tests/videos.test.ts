// Tests for video discovery (lib/videos/*, scripts/find-videos.ts). No real API calls: the clients
// get fake responses, and the script runs against a small local mock of both APIs.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { isBrandChannel, namesProduct, rulesFor, selectVideos, sponsorshipOf, tagsOf, type Candidate } from '../lib/videos/select';
import { YouTube, isoDuration } from '../lib/videos/youtube';
import { TavilyTikTokSearch, TikTokSearch, cleanCaption } from '../lib/videos/tiktok';
import { ageOf, clock, compact, statsLine, FILTERS } from '../lib/videos/display';
import seed from '../data/seed.json' with { type: 'json' };
import type { Product, Video } from '../lib/types';

const catalog = (seed as unknown as { products: Product[] }).products;
const MELT = catalog.find((p) => p.id === 'la-roche-posay-anthelios-melt-in-milk-spf-60')!;
const VANI = catalog.find((p) => p.id === 'vanicream-gentle-facial-cleanser')!;
const CV_HYD = catalog.find((p) => p.id === 'cerave-hydrating-facial-cleanser')!;
const rules = (p: Product) => rulesFor(p, catalog, JSON.parse(readFileSync('data/video-rules.json', 'utf8'))[p.id]);

let n = 0;
const yt = (o: Partial<Candidate>): Candidate => ({
  platform: 'YouTube', videoId: `v${++n}`, url: `https://www.youtube.com/watch?v=v${n}`, title: 'La Roche-Posay Anthelios Melt-in Milk SPF 60 review',
  description: '', creator: `Creator ${n}`, creatorId: `UC${n}`, likes: 1000, comments: 100, views: 50000, durationSec: 480, ...o,
});

// ---- does the video name the exact product? ----

test('names the exact product: title must name it, not just the brand or a sister product', () => {
  assert.ok(namesProduct('La Roche Posay Anthelios Melt-In Milk Sunscreen review', MELT, rules(MELT)));
  assert.ok(namesProduct('Anthelios melt in milk SPF 60: worth it?', MELT, rules(MELT)), 'all identifying words without the brand is fine');
  assert.ok(!namesProduct('La Roche-Posay sunscreen haul', MELT, rules(MELT)), 'brand only');
  assert.ok(!namesProduct('La Roche-Posay Anthelios UV Air Milk review', MELT, rules(MELT)), 'sister product');
  assert.ok(namesProduct('Anthelios UV Air vs Melt-in Milk: which one?', MELT, rules(MELT)), 'a comparison that names ours is fine');
  assert.ok(namesProduct('Anthelios Melt-in Milk: the most hydrating sunscreen?', MELT, rules(MELT)), 'a word from a sister product’s name alone is fine');
  assert.ok(!namesProduct('Vanicream review', VANI, rules(VANI)), 'too vague');
  assert.ok(namesProduct('Vanicream Gentle Facial Cleanser review', VANI, rules(VANI)));
  assert.ok(!namesProduct('CeraVe Hydrating Cream-to-Foam Cleanser review', CV_HYD, rules(CV_HYD)), 'a different CeraVe hydrating cleanser');
  assert.ok(!namesProduct('CeraVe Hydrating Mineral Sunscreen review', CV_HYD, rules(CV_HYD)), 'shares a word, different product');
  assert.ok(namesProduct('CeraVe Hydrating Facial Cleanser honest review', CV_HYD, rules(CV_HYD)));
});

// ---- sponsorship from evidence only ----

test('sponsorship: from evidence only; "not sponsored" only when the creator says so', () => {
  const b = 'La Roche-Posay';
  assert.equal(sponsorshipOf(yt({ paidPromotion: true }), b).sponsored, true);
  assert.match(sponsorshipOf(yt({ paidPromotion: true }), b).reason, /paid promotion/);
  assert.equal(sponsorshipOf(yt({ description: 'Thanks to La Roche-Posay for sponsoring this video!' }), b).sponsored, true);
  assert.equal(sponsorshipOf(yt({ description: 'This product was gifted to me' }), b).sponsored, true);
  assert.equal(sponsorshipOf(yt({ platform: 'TikTok', description: 'love it #ad #larocheposaypartner' }), b).sponsored, true);
  assert.equal(sponsorshipOf(yt({ creator: 'La Roche-Posay USA' }), b).sponsored, true, 'brand’s own channel');
  const denial = sponsorshipOf(yt({ description: 'This video is NOT sponsored. I bought it myself.' }), b);
  assert.equal(denial.sponsored, false, 'the word "sponsored" inside "not sponsored" is not a disclosure');
  assert.equal(sponsorshipOf(yt({ description: 'Shop my favorites here' }), b).sponsored, null, 'silence is not evidence');
  const aff = sponsorshipOf(yt({ description: 'not sponsored! affiliate links: amzn.to/x' }), b);
  assert.deepEqual([aff.sponsored, aff.affiliate], [false, true]);
});

test('brand channels: only the brand itself, not fans who use its name', () => {
  assert.ok(isBrandChannel({ creator: 'La Roche-Posay USA', creatorId: 'UC1' }, 'La Roche-Posay'));
  assert.ok(isBrandChannel({ creator: '@cerave', creatorId: 'cerave' }, 'CeraVe'));
  assert.ok(isBrandChannel({ creator: 'CeraVe Official', creatorId: 'UC2' }, 'CeraVe'));
  assert.ok(!isBrandChannel({ creator: 'ceravereviews', creatorId: 'UC3' }, 'CeraVe'));
  assert.ok(!isBrandChannel({ creator: 'Dr Dray', creatorId: 'UC4' }, 'Drunk Elephant'));
});

test('kinds: experts from how creators describe themselves; critical and how-to from the title', () => {
  assert.ok(tagsOf(yt({ creator: 'Skin Talk', channelAbout: 'Board-certified dermatologist in NYC' })).tags.includes('expert'));
  assert.ok(!tagsOf(yt({ creator: 'Skin Talk', channelAbout: 'I am not a dermatologist, just love skincare' })).tags.includes('expert'));
  assert.ok(tagsOf(yt({ creator: 'Dr Dray' })).tags.includes('expert'));
  assert.ok(!tagsOf(yt({ title: 'Dermatologist reacts to Anthelios Melt-in Milk', creator: 'Beauty Fan' })).tags.includes('expert'), 'a title alone doesn’t make an expert');
  assert.ok(tagsOf(yt({ title: 'Anthelios Melt-in Milk: overrated? Not worth it' })).tags.includes('critical'));
  assert.equal(tagsOf(yt({ title: 'How to apply Anthelios Melt-in Milk under makeup' })).type, 'howto');
});

// ---- choosing ----

test('ranking: more likes and comments rank higher', () => {
  const few = yt({ likes: 40, comments: 3, views: 2000 });
  const many = yt({ likes: 25000, comments: 1800, views: 900000 });
  assert.equal(selectVideos([few, many], MELT, rules(MELT))[0].videoId, many.videoId);
});

test('variety: one per creator, few sponsored, one brand video, and critical / expert / how-to get a place', () => {
  const cands = [
    ...Array.from({ length: 6 }, () => yt({ likes: 20000, paidPromotion: true })),
    yt({ creator: 'Same', creatorId: 'UCsame', likes: 9000 }),
    yt({ creator: 'Same', creatorId: 'UCsame', likes: 8000, title: 'Anthelios Melt-in Milk 30 days later' }),
    yt({ creator: 'La Roche-Posay USA', likes: 50000 }),
    yt({ creator: 'La Roche-Posay', creatorId: 'UClrp2', likes: 40000 }),
    yt({ title: 'Anthelios Melt-in Milk: not worth it?', likes: 30 }),
    yt({ creator: 'Skin Doc', channelAbout: 'board certified dermatologist', likes: 50 }),
    yt({ title: 'How to apply La Roche-Posay Anthelios Melt-in Milk', likes: 20 }),
  ];
  const picks = selectVideos(cands, MELT, rules(MELT), { max: 10 });
  assert.ok(picks.filter((v) => v.sponsored === true).length <= 3);
  assert.ok(picks.filter((v) => v.tags?.includes('brand')).length <= 1, 'the brand’s own videos count as sponsored, so they compete for the same few places');
  assert.equal(picks.filter((v) => v.creator === 'Same').length, 1);
  assert.ok(picks.some((v) => v.tags?.includes('critical')), 'critical review kept despite few likes');
  assert.ok(picks.some((v) => v.tags?.includes('expert')));
  assert.ok(picks.some((v) => v.type === 'howto'));
  assert.notEqual(picks[0].sponsored, true, 'an unsponsored video leads when there is one');
});

test('at most one video from the brand itself', () => {
  const picks = selectVideos([yt({ creator: 'La Roche-Posay USA', likes: 50000 }), yt({ creator: 'La Roche-Posay', creatorId: 'UClrp', likes: 40000 }), yt({ likes: 10 })], MELT, rules(MELT));
  assert.equal(picks.filter((v) => v.tags?.includes('brand')).length, 1);
  assert.match(picks.find((v) => v.tags?.includes('brand'))!.sponsorReason!, /own account/);
});

test('videos checked by hand keep their sponsorship and stay eligible', () => {
  const kept = yt({ platform: 'TikTok', title: 'First impressions', preset: { type: 'review', sponsored: false, sponsorReason: 'Caption says #nonpaidreview.' } });
  const [v] = selectVideos([kept], MELT, rules(MELT));
  assert.deepEqual([v.sponsored, v.sponsorReason], [false, 'Caption says #nonpaidreview.']);
});

test('YouTube numbers carry the date they were read; TikTok has none', () => {
  const [a] = selectVideos([yt({})], MELT, rules(MELT), { checkedAt: '2026-11-20' });
  assert.equal(a.statsCheckedAt, '2026-11-20');
  const [b] = selectVideos([yt({ platform: 'TikTok', likes: null, views: null, comments: null })], MELT, rules(MELT), { checkedAt: '2026-11-20' });
  assert.equal(b.statsCheckedAt, undefined);
});

// ---- API clients (fake responses) ----

const respond = (body: unknown, ok = true) => Promise.resolve({ ok, status: ok ? 200 : 403, json: () => Promise.resolve(body) });

test('YouTube client: reads numbers, length and paid-promotion label; drops private, unembeddable and non-English videos', async () => {
  assert.equal(isoDuration('PT1H2M3S'), 3723);
  assert.equal(isoDuration('PT45S'), 45);
  const v = (id: string, extra: object = {}) => ({
    id, snippet: { title: `t ${id}`, description: 'd', channelTitle: 'c', channelId: 'UCx', publishedAt: '2025-03-01T00:00:00Z', thumbnails: { medium: { url: `https://i.ytimg.com/vi/${id}/mqdefault.jpg` } } },
    statistics: { viewCount: '1000', likeCount: '50', commentCount: '5' }, contentDetails: { duration: 'PT8M' }, status: { privacyStatus: 'public', embeddable: true }, ...extra,
  });
  const client = new YouTube('k', () =>
    respond({ items: [v('a', { paidProductPlacementDetails: { hasPaidProductPlacement: true } }), v('b', { status: { privacyStatus: 'private', embeddable: true } }), v('c', { status: { privacyStatus: 'public', embeddable: false } }), { ...v('d'), snippet: { ...v('d').snippet, defaultAudioLanguage: 'es' } }, { ...v('e'), statistics: { viewCount: '10' } }] }),
  );
  const out = await client.details(['a', 'b', 'c', 'd', 'e']);
  assert.deepEqual(out.map((c) => c.videoId), ['a', 'e']);
  assert.deepEqual([out[0].likes, out[0].durationSec, out[0].paidPromotion, out[0].publishedAt], [50, 480, true, '2025-03-01']);
  assert.equal(out[1].likes, null, 'hidden likes stay unknown, never 0');
  assert.equal(client.units, 1);
  const quota = new YouTube('k', () => respond({ error: { errors: [{ reason: 'quotaExceeded' }] } }, false));
  await assert.rejects(quota.search('x'), /quota/);
});

test('TikTok search: video links and captions from results; other links ignored', async () => {
  assert.equal(cleanCaption('Loving my <strong>Anthelios</strong> #sunscreen | TikTok'), 'Loving my Anthelios #sunscreen');
  assert.equal(cleanCaption('TikTok video from Ann (@ann): "melt in milk review".'), 'melt in milk review');
  const client = new TikTokSearch('k', () =>
    respond({ web: { results: [
      { url: 'https://www.tiktok.com/@ann/video/7300000000000000001', title: 'Anthelios Melt in Milk review | TikTok', description: 'honest review #notsponsored' },
      { url: 'https://www.tiktok.com/discover/anthelios', title: 'Anthelios | TikTok' },
      { url: 'https://www.tiktok.com/@ann/video/7300000000000000001?lang=en', title: 'dup' },
    ] } }),
  );
  const out = await client.search('x');
  assert.equal(out.length, 1);
  assert.deepEqual([out[0].videoId, out[0].creator, out[0].likes], ['7300000000000000001', '@ann', null]);
});

test('Tavily TikTok search: asks only tiktok.com, reads links and captions from results', async () => {
  let sent: any = null;
  const client = new TavilyTikTokSearch('tvly-test', (url, init) => {
    sent = { url, headers: init?.headers, body: JSON.parse(init?.body ?? '{}') };
    return respond({ results: [
      { url: 'https://www.tiktok.com/@ann/video/7300000000000000002', title: 'Vanicream Gentle Facial Cleanser review | TikTok', content: 'my holy grail #notsponsored', score: 0.9 },
      { url: 'https://www.tiktok.com/tag/vanicream', title: 'vanicream', content: '' },
    ] });
  });
  const out = await client.search('Vanicream Gentle Facial Cleanser review');
  assert.deepEqual(sent.body.include_domains, ['tiktok.com']);
  assert.equal(sent.headers.Authorization, 'Bearer tvly-test');
  assert.deepEqual(out.map((c) => [c.videoId, c.title, c.description]), [['7300000000000000002', 'Vanicream Gentle Facial Cleanser review', 'my holy grail #notsponsored']]);
  const err = new TavilyTikTokSearch('bad', () => respond({ detail: { error: 'Unauthorized: missing or invalid API key.' } }, false));
  await assert.rejects(err.search('x'), /Unauthorized/);
});

// ---- the script, end to end, against a local mock of both APIs ----

test('npm run videos: picks videos for one product and rewrites only that product in seed.json', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'glowcheck-videos-'));
  const file = join(dir, 'seed.json');
  const original = readFileSync('data/seed.json', 'utf8');
  writeFileSync(file, original);
  const yv = (id: string, title: string, channel: string, likes: number, extra: object = {}) => ({
    id, snippet: { title, description: '', channelTitle: channel, channelId: `UC${channel}`, publishedAt: '2025-06-01T00:00:00Z', thumbnails: { medium: { url: `https://i.ytimg.com/vi/${id}/mqdefault.jpg` } } },
    statistics: { viewCount: String(likes * 40), likeCount: String(likes), commentCount: String(Math.round(likes / 10)) }, contentDetails: { duration: 'PT9M' }, status: { privacyStatus: 'public', embeddable: true }, ...extra,
  });
  const server = createServer((req, res) => {
    const u = new URL(req.url!, 'http://x');
    res.setHeader('content-type', 'application/json');
    if (u.pathname === '/tavily') {
      // TikTok search (Tavily): must be limited to tiktok.com and carry the key.
      if (req.headers.authorization !== 'Bearer tvly-test') return res.end(JSON.stringify({ results: [] }));
      return res.end(JSON.stringify({ results: [{ url: 'https://www.tiktok.com/@skinbyann/video/7311111111111111111', title: 'La Roche-Posay Anthelios Melt-in Milk honest review | TikTok', content: 'not sponsored, just love it' }] }));
    }
    if (u.pathname.endsWith('/search')) return res.end(JSON.stringify({ items: ['y1', 'y2', 'y3'].map((videoId) => ({ id: { videoId } })) }));
    if (u.pathname.endsWith('/videos')) {
      return res.end(JSON.stringify({ items: [
        yv('y1', 'La Roche-Posay Anthelios Melt-in Milk SPF 60 review after 3 months', 'GoodSkin', 12000),
        yv('y2', 'Anthelios Melt-in Milk SPF 60: dermatologist explains', 'SkinDoc', 800),
        yv('y3', 'My summer sunscreen haul', 'Hauls', 99000),
      ] }));
    }
    if (u.pathname.endsWith('/channels')) return res.end(JSON.stringify({ items: [{ id: 'UCSkinDoc', snippet: { title: 'SkinDoc', description: 'Board-certified dermatologist' } }] }));
    res.statusCode = 404;
    res.end('{}');
  });
  await new Promise<void>((r) => server.listen(0, r));
  const port = (server.address() as { port: number }).port;
  // Async on purpose: the mock server lives in this process, so it must keep answering while the script runs.
  const run = await new Promise<{ status: number | null; stdout: string; stderr: string }>((resolve) => {
    const child = spawn(process.execPath, ['--import', 'tsx', 'scripts/find-videos.ts', '--only', MELT.id], {
      env: { ...process.env, YOUTUBE_API_KEY: 'test', TAVILY_API_KEY: 'tvly-test', BRAVE_SEARCH_API_KEY: '', GLOWCHECK_YOUTUBE_BASE: `http://127.0.0.1:${port}`, GLOWCHECK_TAVILY_BASE: `http://127.0.0.1:${port}/tavily`, GLOWCHECK_SEED_FILE: file },
    });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (d) => (stdout += d));
    child.stderr.on('data', (d) => (stderr += d));
    const timer = setTimeout(() => child.kill(), 60000);
    child.on('close', (status) => {
      clearTimeout(timer);
      resolve({ status, stdout, stderr });
    });
  });
  server.close();
  assert.equal(run.status, 0, run.stderr + run.stdout);
  const after = JSON.parse(readFileSync(file, 'utf8')).products as Product[];
  const melt = after.find((p) => p.id === MELT.id)!;
  const ids = melt.videos.map((v) => v.videoId);
  assert.ok(ids.includes('y1') && ids.includes('y2'), 'both product videos picked');
  assert.ok(!ids.includes('y3'), 'the haul that doesn’t name the product is left out');
  assert.ok(ids.includes('7311111111111111111'), 'new TikTok found through Tavily');
  assert.ok(MELT.videos.every((v) => ids.includes(v.videoId)), 'videos already checked by hand are kept');
  const doc = melt.videos.find((v) => v.videoId === 'y2')!;
  assert.ok(doc.tags?.includes('expert'));
  assert.equal(melt.videos.find((v) => v.videoId === 'y1')!.likes, 12000);
  const others = (ps: Product[]) => JSON.stringify(ps.filter((p) => p.id !== MELT.id));
  assert.equal(others(after), others(catalog), 'no other product changed');
});

// ---- showing videos ----


test('display: compact numbers, video length and age', () => {
  assert.deepEqual([compact(950), compact(1234), compact(25300), compact(2_500_000)], ['950', '1.2K', '25K', '2.5M']);
  assert.deepEqual([clock(545), clock(3723), clock(undefined)], ['9:05', '1:02:03', null]);
  const now = new Date('2026-11-20T12:00:00Z');
  assert.deepEqual([ageOf('2026-11-01', now), ageOf('2026-06-01', now), ageOf('2023-11-01', now)], ['3 wk ago', '6 mo ago', '3 yr ago']);
});

test('display: YouTube numbers older than 30 days are never shown; unknown numbers are left out', () => {
  const v = { platform: 'YouTube', title: 't', creator: 'c', url: 'u', type: 'review', sponsored: null, likes: 12000, comments: 340, views: 1_200_000 } as const;
  const now = new Date('2026-11-20T00:00:00Z');
  assert.equal(statsLine({ ...v, statsCheckedAt: '2026-11-10' }, now), '12K likes · 340 comments · 1.2M views');
  assert.equal(statsLine({ ...v, statsCheckedAt: '2026-09-01' }, now), null, 'stale');
  assert.equal(statsLine({ ...v }, now), null, 'never checked');
  assert.equal(statsLine({ ...v, statsCheckedAt: '2026-11-10', comments: null, views: null }, now), '12K likes');
});

test('display: filters match the right videos', () => {
  const f = (k: string) => FILTERS.find((x) => x.key === k)!.test;
  const v: Video = { platform: 'TikTok', title: 't', creator: 'c', url: 'u', type: 'howto', sponsored: null, tags: ['expert'] };
  assert.ok(f('howto')(v) && f('expert')(v) && f('TikTok')(v) && !f('review')(v) && !f('critical')(v));
});
