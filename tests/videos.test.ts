// Tests for video discovery (lib/videos/*, scripts/find-videos.ts). No real API calls: the clients
// get fake responses, and the script runs against a small local mock of both APIs.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { isBrandChannel, namesProduct, notApplicable, rulesFor, selectVideos, sponsorshipOf, tagsOf, type Candidate } from '../lib/videos/select';
import { YouTube, chaptersOf, isoDuration } from '../lib/videos/youtube';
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
  assert.ok(!namesProduct('Anthelios Melt in Milk Sunscreen SPF 100', MELT, rules(MELT)), 'a different SPF is a different formula');
  assert.ok(namesProduct('Anthelios Melt in Milk SPF60 review', MELT, rules(MELT)), 'same SPF, written without a space');
  assert.ok(namesProduct('Anthelios Melt in Milk review', MELT, rules(MELT)), 'no SPF in the title is fine');
  const LRP_DR = catalog.find((p) => p.id === 'la-roche-posay-toleriane-double-repair')!;
  assert.ok(!namesProduct('Toleriane Double Repair Facial Moisturizer with SPF 30 review', LRP_DR, rules(LRP_DR)), 'the SPF version of a moisturizer is another product');
  const UVAIR = catalog.find((p) => p.id === 'la-roche-posay-anthelios-uv-air-spf-50')!;
  assert.ok(!namesProduct('Anthelios Sun Sticks SPF50 | UV Air vs UV Sport', UVAIR, rules(UVAIR)), '"never" words stop even comparisons');
  const DDM = catalog.find((p) => p.id === 'clinique-dramatically-different-moisturizing-gel')!;
  assert.ok(!namesProduct('NEW! Clinique Dramatically Different Hydrating Jelly!', DDM, rules(DDM)));
  assert.ok(namesProduct('Clinique Dramatically Different Moisturizing Gel vs Jelly', DDM, rules(DDM)), 'a comparison with the sister product is fine');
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
  assert.equal(sponsorshipOf(yt({ description: 'Disclaimer: The product displayed was bought by me.' }), b).sponsored, false, 'a real channel’s wording');
  assert.equal(sponsorshipOf(yt({ description: 'I paid for it myself, all opinions my own' }), b).sponsored, false);
  assert.equal(sponsorshipOf(yt({ description: 'Interested in becoming a sponsor? Email us' }), b).sponsored, null, 'an invitation to sponsor isn’t a disclosure');
  assert.equal(sponsorshipOf(yt({ platform: 'TikTok', title: 'ad Unfortunately I used them all in high school' }), b).sponsored, true, 'TikTok’s own ad label');
  const aff = sponsorshipOf(yt({ description: 'not sponsored! affiliate links: amzn.to/x' }), b);
  assert.deepEqual([aff.sponsored, aff.affiliate], [false, true]);
});

test('brand channels: regional accounts and parent companies count as the brand', () => {
  assert.ok(isBrandChannel({ creator: 'La Roche-Posay Singapore', creatorId: 'UC9' }, 'La Roche-Posay'));
  assert.ok(isBrandChannel({ creator: "Kiehl's Canada", creatorId: 'UC8' }, "Kiehl's"));
  assert.ok(isBrandChannel({ creator: 'DECIEM', creatorId: 'UC7' }, 'The Ordinary', ['DECIEM']));
  assert.ok(isBrandChannel({ creator: '@peachandlilyofficial', creatorId: 'peachandlilyofficial' }, 'Peach & Lily'));
  const own = selectVideos([yt({ creator: 'Peach & Lily', channelAbout: 'founded by a celebrity esthetician', title: 'La Roche-Posay Anthelios Melt-in Milk review' })], { brand: 'Peach & Lily', name: 'Anthelios Melt-in Milk' });
  assert.ok(!own[0].tags?.includes('expert'), 'the brand’s own video isn’t an independent expert opinion');
});

test('brand channels: only the brand itself, not fans who use its name', () => {
  assert.ok(isBrandChannel({ creator: 'La Roche-Posay USA', creatorId: 'UC1' }, 'La Roche-Posay'));
  assert.ok(isBrandChannel({ creator: '@cerave', creatorId: 'cerave' }, 'CeraVe'));
  assert.ok(isBrandChannel({ creator: 'CeraVe Official', creatorId: 'UC2' }, 'CeraVe'));
  assert.ok(!isBrandChannel({ creator: 'ceravereviews', creatorId: 'UC3' }, 'CeraVe'));
  assert.ok(!isBrandChannel({ creator: 'Dr Dray', creatorId: 'UC4' }, 'Drunk Elephant'));
});

test('experts: only when creators describe themselves as one (real channel descriptions)', () => {
  const ex = (creator: string, channelAbout: string) => tagsOf(yt({ creator, channelAbout })).tags.includes('expert');
  assert.ok(ex('Dr Dray', 'Hi and welcome to my channel! I am a dermatologist and skin care enthusiast'));
  assert.ok(ex('Doctorly', 'Evidenced-based skin care, dermatology, and medicine. Channel run by double Board-Certified Dermatologists'));
  assert.ok(ex('Mo skin lab', "Hi, I'm Mohammed, a pharmacist, science communicator"));
  assert.ok(ex('Cristina’s Corner', "My name is Cristina and I'm a Licensed Esthetician and Licensed Massage Therapist"));
  assert.ok(ex('Nadia Vega', 'esthetician 10+ yrs 📍 los angeles'));
  assert.ok(ex('Dr. Arsalan Aspires', 'Yaseen Arsalan, PharmD. Your Wellness First'));
  assert.ok(ex('Dr. Julian Sass', 'Dr. Julian Sass is a cosmetic scientist, brand consultant'));
  assert.ok(ex('Oluchi Onuigbo', 'Honest beauty advice from an aesthetician who’s actually tried almost everything'));
  assert.ok(ex('taraMD', 'Hey, I’m Dr. Tara'), '"MD" in the name');
  assert.ok(!ex('SkinZone', 'Not medical advice. Always speak with your doctor or dermatologist about your own skin.'), 'a mention isn’t a credential');
  assert.ok(!ex('Dr. Michelle Daf', 'As an Educational Psychologist my goal is to'), 'a bare "Dr" can be any doctorate');
  assert.ok(!ex('Glow Daily', 'Reviewing a dermatologist recommended routine every week'));
});

test('kinds: experts from how creators describe themselves; critical and how-to from the title', () => {
  assert.ok(tagsOf(yt({ creator: 'Skin Talk', channelAbout: 'Board-certified dermatologist in NYC' })).tags.includes('expert'));
  assert.ok(!tagsOf(yt({ creator: 'Skin Talk', channelAbout: 'I am not a dermatologist, just love skincare' })).tags.includes('expert'));
  assert.ok(tagsOf(yt({ creator: 'taraMD' })).tags.includes('expert'), '"MD" in the name');
  assert.ok(!tagsOf(yt({ creator: 'Dr Dray' })).tags.includes('expert'), 'a bare "Dr" in the name isn’t enough on its own (her channel description is)');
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

test('a hand-checked video wins over the same video found again by search', () => {
  const hand = yt({ platform: 'TikTok', videoId: 'tt1', title: 'Anthelios Melt-in Milk for summer', preset: { type: 'review', sponsored: true, sponsorReason: 'Caption says #larocheposaypartner.' } });
  const again = { ...hand, preset: undefined, title: 'Summer Suncare// Anthelios Melt-in Milk ...', description: '' };
  for (const order of [[hand, again], [again, hand]]) {
    const [v] = selectVideos(order, MELT, rules(MELT));
    assert.deepEqual([v.sponsored, v.title], [true, 'Anthelios Melt-in Milk for summer']);
  }
  assert.equal(cleanCaption('Summer Suncare// Anthelios Melt-in Milk Sunscreen ... - TikTok'), 'Summer Suncare// Anthelios Melt-in Milk Sunscreen');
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
  assert.equal(cleanCaption('Title: brittdelahoy on TikTok\nHonest Review of Kiehl’s Ultra Facial Cream Dupe | TikTok'), 'Honest Review of Kiehl’s Ultra Facial Cream Dupe');
  assert.equal(cleanCaption('Image 1: I’ve been using the @Vacation Inc. shake shake'), 'I’ve been using the @Vacation Inc. shake shake');
  assert.equal(cleanCaption('Tatcha Water Cream vs Dewy Cream | TikTok. Fresh Rose Moisturizer'), 'Tatcha Water Cream vs Dewy Cream');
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
      env: { ...process.env, YOUTUBE_API_KEY: 'test', TAVILY_API_KEY: 'tvly-test', BRAVE_SEARCH_API_KEY: '', GLOWCHECK_YOUTUBE_BASE: `http://127.0.0.1:${port}`, GLOWCHECK_TAVILY_BASE: `http://127.0.0.1:${port}/tavily`, GLOWCHECK_SEED_FILE: file, GLOWCHECK_CACHE_DIR: join(dir, 'cache') },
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
  assert.ok(MELT.videos.filter((v) => !v.source && v.platform === 'TikTok').every((v) => ids.includes(v.videoId)), 'videos checked by hand are kept');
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

// ---- applicability, chapters, TikTok first ----

const TATCHA = catalog.find((p) => p.id === 'tatcha-the-water-cream')!;

test('a one-word product name must appear as a phrase (real titles)', () => {
  assert.ok(!namesProduct('Are they worth the $? Laneige Water Bank Blue Hyaluronic Cream + Tatcha The Dewy Skin Cream', TATCHA, rules(TATCHA)));
  assert.ok(namesProduct('Tatcha Water Cream Review - is it worth it?', TATCHA, rules(TATCHA)));
  assert.ok(namesProduct('Difference between Tatcha Dewy cream and water cream', TATCHA, rules(TATCHA)));
  assert.ok(namesProduct('Cerave Hydrating Vs Foaming Cleanser | Honest Review', CV_HYD, rules(CV_HYD)), 'comparisons name both on purpose');
});

test('not worth showing: stores, other languages, roundups, routines, shop listings, low-effort uploads (real titles)', () => {
  const tt = (title: string, creator = '@someone') => yt({ platform: 'TikTok', title, creator, creatorId: creator.replace('@', '') });
  assert.match(notApplicable(tt('The Ordinary Natural Moisturizing Factors + HA: Review & Routine', '@selfridgesbeauty'))!, /store/);
  assert.match(notApplicable(tt('CeraVe Hydrating Facial Cleanser Review: Dry Skin Ke Liye Best?'))!, /English/);
  assert.match(notApplicable(tt("Kiehl's Ultra Facial Cream review (in Turkish)"))!, /English/);
  assert.match(notApplicable(yt({ title: 'CERAVE HYDRATING FACIAL CLEANSER Review || Maganda ba sa acne prone skin?' }))!, /English/);
  assert.match(notApplicable(tt('Best Cleansers for Dry Skin in 2022', '@hyram'))!, /roundup/);
  assert.match(notApplicable(tt('Neutrogena Hydro Boost Water Gel: My Bed Rotting Morning Routine'))!, /routine/);
  assert.match(notApplicable(tt('CeraVe – PM Facial Moisturizing Lotion 89ml Ultra lightweight, oil-free'))!, /shop/);
  assert.match(notApplicable(yt({ likes: 3 }))!, /likes/);
  assert.equal(notApplicable(tt('CeraVe PM Lotion Honest 1-Week Review')), null);
  assert.equal(notApplicable(yt({ likes: 25 })), null);
  assert.equal(notApplicable(yt({ title: 'Best Cleansers for Dry Skin 2025' }), true), null, 'a roundup is fine when we start at this product’s part');
});

test('chapters from a description, and a roundup that starts at this product’s part', () => {
  const desc = 'My picks!\n0:00 Intro\n1:05 - CeraVe Foaming Facial Cleanser\n3:20 Vanicream Gentle Facial Cleanser\n(5:42) Final thoughts\nShop: link';
  assert.deepEqual(chaptersOf(desc), [{ t: 0, label: 'Intro' }, { t: 65, label: 'CeraVe Foaming Facial Cleanser' }, { t: 200, label: 'Vanicream Gentle Facial Cleanser' }, { t: 342, label: 'Final thoughts' }]);
  assert.deepEqual(chaptersOf('Watch at 2:15 for the texture'), [], 'a stray time isn’t a chapter list');
  const roundup = yt({ title: 'Best Cleansers for Dry & Sensitive Skin', likes: 9000, chapters: chaptersOf(desc) });
  const [v] = selectVideos([roundup], VANI, rules(VANI));
  assert.equal(v.startSec, 200, 'starts where Vanicream comes up');
  assert.ok(v.chapters!.length === 4);
  assert.deepEqual(selectVideos([roundup], CV_HYD, rules(CV_HYD)), [], 'not a product that has no chapter');
});

test('TikTok first, then YouTube; up to 8 TikTok and 4 YouTube', () => {
  const ys = Array.from({ length: 7 }, () => yt({ likes: 90000 }));
  const ts = Array.from({ length: 10 }, (_, i) => yt({ platform: 'TikTok', likes: null, views: null, comments: null, searchRank: i }));
  const picks = selectVideos([...ys, ...ts], MELT, rules(MELT));
  assert.deepEqual([picks.filter((v) => v.platform === 'TikTok').length, picks.filter((v) => v.platform === 'YouTube').length], [8, 4]);
  const firstYouTube = picks.findIndex((v) => v.platform === 'YouTube');
  assert.ok(picks.slice(firstYouTube).every((v) => v.platform === 'YouTube'), 'all TikToks come before the YouTube videos');
});

test('more evidence and cleaner TikTok results (real captions and titles)', () => {
  const b = 'Neutrogena';
  const tt = (o: Partial<Candidate>) => yt({ platform: 'TikTok', ...o });
  assert.equal(sponsorshipOf(tt({ description: 'NeutrogenaPartner I FW Hydro Boost because it works' }), b).sponsored, true);
  assert.equal(sponsorshipOf(tt({ description: 'Vacation Shake Shake Mineral Milk SPF 50 ~PR' }), b).sponsored, true);
  assert.equal(sponsorshipOf(yt({ description: 'For Business Enquires/PR - poshytix@gmail.com. For PR inquiries email me' }), b).sponsored, null, 'a PR contact line isn’t a disclosure');
  assert.equal(sponsorshipOf(tt({ description: 'For PR inquiries: hello@me.com' }), b).sponsored, null);
  assert.match(notApplicable(tt({ title: 'Dermatologist-Recommended Cleansers I Repurchase' }))!, /roundup/);
  assert.match(notApplicable(tt({ title: 'Neutrogena Hydro Boost Water Gel review', creator: '@dcharmsbodyshopgh', creatorId: 'dcharmsbodyshopgh' }))!, /shop/);
  const SQ = catalog.find((p) => p.id === 'the-ordinary-squalane-cleanser')!;
  const inkey = tt({ title: 'Honest Review of The Inkey List Salicylic Acid Cleanser', description: 'better than my old The Ordinary Squalane Cleanser' });
  assert.deepEqual(selectVideos([inkey], SQ, rules(SQ)), [], 'the title is about another product, whatever the caption mentions');
  const generic = tt({ title: 'TikTok - Make Your Day', description: 'The Ordinary Squalane Cleanser melts my makeup off' });
  assert.equal(selectVideos([generic], SQ, rules(SQ)).length, 1, 'no real title: judged by the caption');
});

test('an alias names the product, but never-words still win', () => {
  const p = { brand: 'Black Girl Sunscreen', name: 'Moisturizing Sunscreen Lotion SPF 30' };
  const rules = { aliases: ['black girl sunscreen spf 30'], never: ['mineral', 'make it glow'] };
  assert.equal(namesProduct('Black Girl Sunscreen SPF 30 Review', p, rules), true);
  assert.equal(namesProduct('Black Girl Sunscreen Make It Glow SPF 30 Review', p, rules), false);
  assert.equal(namesProduct('Black Girl Sunscreen Review: No White Cast Mineral SPF 30', p, rules), false);
  assert.equal(namesProduct('Black Girl Sunscreen SPF 30 Review', p), false);
});

test('~PR~ in a TikTok caption counts as sponsored; positive breakout mentions are not critical', () => {
  const base = { platform: 'TikTok' as const, videoId: '1', url: 'u', creator: '@a', creatorId: 'a', searchRank: 0, views: null, likes: null, comments: null };
  assert.equal(sponsorshipOf({ ...base, title: 'my fave cleanser ~PR~', description: '' }, 'CeraVe').sponsored, true);
  assert.equal(tagsOf({ ...base, title: 'cleanser that won’t cause breakouts', description: 'no breakouts at all' }).tags.includes('critical'), false);
  assert.equal(tagsOf({ ...base, title: 'this gave me breakouts', description: '' }).tags.includes('critical'), true);
});

test('titles in another writing system are not English', () => {
  const base = { platform: 'TikTok' as const, videoId: '1', url: 'u', creator: '@a', creatorId: 'a', searchRank: 0, views: null, likes: null, comments: null, description: '' };
  assert.equal(notApplicable({ ...base, title: 'รีวิวรองพื้น e.l.f. Halo Glow Liquid Filter' }), 'not in English');
  assert.equal(notApplicable({ ...base, title: 'e.l.f. Camo Liquid Blush review: 9 kleuren, €8 & applicator' }), 'not in English');
  assert.equal(notApplicable({ ...base, title: 'e.l.f. Halo Glow Liquid Filter Review' }), null);
});
