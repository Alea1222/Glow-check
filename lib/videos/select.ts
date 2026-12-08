// Which videos to show for a product. Pure functions only (tests/videos.test.ts).
//
// Input: candidate videos found by scripts/find-videos.ts (YouTube Data API, and TikTok via a
// web search API). Output: a short, varied list, best first.
//
// The rules, in order:
//   1. Only videos whose own title (or TikTok caption) names this exact product. The brand alone,
//      or a sister product ("Water Cream" when we sell "Water Gel"), isn't enough.
//   2. Sponsorship from evidence only: YouTube's "paid promotion" label, a disclosure in the
//      description/caption, or the brand's own channel → sponsored. "Not sponsored" only when the
//      creator says so. Otherwise unknown ("Not checked"). Affiliate links are noted separately.
//   3. Ranked by how many people found it worth engaging with (likes, then comments, then views),
//      how clearly it's about the product, and a small penalty for sponsored or brand videos.
//   4. Varied: one video per creator, at most a few sponsored, at most one from the brand, and
//      the best critical, expert, how-to and comparison videos get a place when they exist.

import type { Product, Video, VideoTag } from '../types';

export type Candidate = {
  platform: 'YouTube' | 'TikTok';
  videoId: string;
  url: string;
  title: string;
  /** YouTube description, or the TikTok caption from the search result. */
  description: string;
  creator: string;
  creatorId: string; // channel id or TikTok handle: used for "one per creator"
  channelUrl?: string;
  /** The channel's own description (YouTube), used to recognise dermatologists etc. */
  channelAbout?: string;
  thumbnail?: string;
  publishedAt?: string; // YYYY-MM-DD
  durationSec?: number;
  views?: number | null;
  likes?: number | null;
  comments?: number | null;
  /** YouTube's own "includes paid promotion" label. */
  paidPromotion?: boolean;
  /** Position in the search results (0 = first). */
  searchRank?: number;
  /**
   * A video that was already checked by hand (e.g. its full caption was read): its type and
   * sponsorship are kept as they were, and it doesn't need to pass the title check again.
   */
  preset?: Pick<Video, 'type' | 'sponsored' | 'tags' | 'sponsorReason'>;
  /** Added by hand originally (kept as source "manual"), but judged from fresh data. */
  addedByHand?: boolean;
  /** Chapters from a YouTube description ("2:15 Texture"), in seconds. */
  chapters?: { t: number; label: string }[];
};

export type Picked = Video & { score: number };

// ---- words ----

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[’']/g, '')
    .replace(/[^a-z0-9+]+/g, ' ')
    .trim();
const words = (s: string) => norm(s).split(' ').filter(Boolean);

// Words that say what kind of product it is but not which one.
const GENERIC = new Set([
  'the', 'a', 'an', 'and', 'with', 'for', 'of', 'to', 'in', 'by', 'face', 'facial', 'daily', 'broad', 'spectrum', 'spf',
  'sunscreen', 'sun', 'screen', 'cleanser', 'moisturizer', 'moisturiser', 'moisturizing', 'lotion', 'cream', 'gel', 'serum',
  'oz', 'fl', 'ml', 'skin', 'sensitive', 'dry', 'oily', 'new', 'body',
]);
// Numbers like the 30 in "SPF 30" don't identify a product on their own.
const isDistinct = (w: string) => !GENERIC.has(w) && !/^\d+$/.test(w);

/** The words that identify this product (from its name), and its brand as one string. */
export function productTerms(p: Pick<Product, 'brand' | 'name'>) {
  const brand = norm(p.brand).replace(/\s+/g, ' ');
  const distinct = [...new Set(words(p.name).filter(isDistinct))];
  // Products whose name is only generic words ("Gentle Facial Cleanser"): use every name word.
  const nameWords = words(p.name).filter((w) => !/^\d+$/.test(w) && !['the', 'a', 'and', 'with', 'for', 'of'].includes(w));
  return { brand, distinct: distinct.length ? distinct : nameWords };
}

/**
 * Extra checks for one product (data/video-rules.json, plus ones worked out from the catalog):
 *   must    – every one of these words must appear
 *   mustAny – at least one must appear (e.g. "cleanser" / "face wash" when the name is mostly generic)
 *   mustNot – none may appear, unless the video is a comparison (e.g. a sister product's name)
 */
export type Rules = {
  must?: string[];
  mustAny?: string[];
  mustNot?: string[];
  /** Like mustNot, but a comparison doesn't get past it (e.g. "stick" for a serum sunscreen). */
  never?: string[];
  /** The product has no SPF, so a title naming an SPF is about another version (e.g. "… with SPF 30"). */
  noSpf?: boolean;
  /** Other names the brand posts under (regional accounts are recognised anyway), e.g. "DECIEM". */
  brandAccounts?: string[];
  /** The same brand's other products: a title that names one of them is about that product instead. */
  sisters?: Pick<Product, 'brand' | 'name'>[];
  /** What people actually call it, when that isn't the full name ("Black Girl Sunscreen SPF 30" for the
   *  original lotion). Naming an alias counts as naming the product; every other check still applies. */
  aliases?: string[];
};

/**
 * Does this title / caption name the exact product?
 * - all of the product's identifying words must appear (one word may be missing when there are 4+),
 * - and the brand must appear, unless every identifying word does and there are at least two,
 * - and none of the rule's "mustNot" words (e.g. a sister product) may appear, unless it's a comparison.
 */
export function namesProduct(text: string, p: Pick<Product, 'brand' | 'name'>, rules: Rules = {}): boolean {
  const t = ` ${norm(text)} `;
  const has = (w: string) => t.includes(` ${norm(w)} `) || (w.length > 4 && t.includes(norm(w))); // "meltin" / "melt-in"
  const { brand, distinct } = productTerms(p);
  const alias = (rules.aliases ?? []).some((a) => t.includes(` ${norm(a)} `));
  const hit = alias ? distinct.length : distinct.filter(has).length;
  const need = distinct.length >= 4 ? distinct.length - 1 : distinct.length;
  if (hit < need) return false;
  // One identifying word ("Water" in "The Water Cream") is easy to hit by accident ("Laneige Water Bank"):
  // it must come right before a word from the product's name or category ("water cream", "gentle facial cleanser").
  if (!alias && distinct.length === 1 && !/\b(vs|versus|compared?|comparison)\b/.test(t)) {
    const ws = words(text);
    const nameRest = new Set(words(p.name).filter((w) => w !== distinct[0]));
    const after = (i: number) => ws.slice(i + 1, i + 4);
    const ok = ws.some((w, i) => w === distinct[0] && after(i).some((x) => nameRest.has(x) || (rules.mustAny ?? []).some((m) => norm(m) === x)));
    if (!ok) return false;
  }
  const brandOk = alias || has(brand) || brand.split(' ').every(has) || (hit === distinct.length && distinct.length >= 2);
  if (!brandOk) return false;
  if ((rules.must ?? []).some((w) => !has(w))) return false;
  if ((rules.never ?? []).some(has)) return false;
  if (rules.mustAny?.length && !rules.mustAny.some(has)) return false;
  const comparison = /\b(vs|versus|compared?|comparison)\b/.test(t);
  if (!comparison && (rules.mustNot ?? []).some(has)) return false;
  // A different SPF is a different formula ("Melt-in Milk SPF 100" isn't our SPF 60).
  const spfOf = (x: string) => [...norm(x).matchAll(/\bspf ?(\d{2,3})\b/g)].map((m) => m[1]);
  const ours = spfOf(p.name);
  const theirs = spfOf(text);
  if (!comparison && ours.length && theirs.length && !theirs.some((n) => ours.includes(n))) return false;
  if (!comparison && rules.noSpf && (theirs.length || /\bwith spf\b/.test(t))) return false;
  // Names a sister product too ("UV Air" when we want "Melt-in Milk")? Then it's about that one,
  // unless it also names ours more completely, or it's a comparison.
  if (!comparison) {
    for (const s of rules.sisters ?? []) {
      if (!namesProduct(text, s, { mustAny: undefined })) continue;
      const theirs = productTerms(s).distinct.filter(has).length / Math.max(1, productTerms(s).distinct.length);
      if (theirs >= hit / distinct.length) return false;
    }
  }
  return true;
}

// ---- is it worth showing at all? ----

/** A title that says nothing about the video ("TikTok - Make Your Day", "name on TikTok", "Reply to @x"). */
export function genericTitle(title: string): boolean {
  const t = norm(title);
  return !t || /^tiktok( make your day)?$/.test(t) || / on tiktok$/.test(t) || /^reply to\b/.test(t) || /^(replying to|duet with|stitch with)\b/.test(t) || /^video (currently )?unavailable$/.test(t) || /^looking for videos\b/.test(t);
}

// Stores and shops: they're selling the product, so it's an ad for it, and rarely a review.
const RETAILERS = /^@?(sephora|ulta|ultabeauty|selfridges|selfridgesbeauty|boots|bootsuk|target|walmart|amazon|cultbeauty|lookfantastic|dermstore|spacenk|sokoglam|yesstyle|stylevana|olive ?young|oliveyoung|nordstrom|macys|beautybay|feelunique|superdrug|cvs|walgreens|douglas)\b/;
// A few common words in languages other than English (the site is in English).
// Titles mostly in another writing system (Thai, Korean, Japanese, Chinese, Arabic, Cyrillic, Devanagari…).
const OTHER_SCRIPT = /[\u0400-\u04FF\u0600-\u06FF\u0900-\u097F\u0E00-\u0E7F\u3040-\u30FF\u3400-\u9FFF\uAC00-\uD7AF]{3,}/u;
const NOT_ENGLISH = /\b(kleuren|en de|het is|ik heb|ke liye|kya|kaise|nahi|accha|bahut|maganda|talaga|po ba|ito ay|para el|para la|muy bueno|con el|nao|tambem|bu krem|cok|ve bu|sehr|und die|mit der|tres bien|c est|pour la|yang|untuk|dengan|bagus|fur (die|meine|optimale|trockene)|hautpflege|und (die|der|das)|ist (sehr|nicht))\b/;
const LANGUAGE_NOTE = /\(in (turkish|spanish|hindi|urdu|arabic|french|german|portuguese|tagalog|korean|japanese|chinese|vietnamese|indonesian|malay|thai|russian|italian|polish)\)/;
const ROUNDUP = /\b(best|top \d+|\d+ best|favou?rites?|holy grail|tier list|ranking|ranked|recommended|i repurchase|must haves?|picks)\b.{0,40}\b(cleansers|face wash(es)?|moisturi[sz]ers|sunscreens|spfs|products|skincare)\b|\b(cleansers|face wash(es)?|moisturi[sz]ers|sunscreens|products) (i|we) (repurchase|recommend|love|use)\b|\b(dermatologist|derm) recommended (face wash|cleanser|moisturizer|sunscreen) for\b/;
// Shops selling it: their handle says so ("…bodyshop…", "…store", "beautybar…").
const SHOP_ACCOUNT = /(shop|store|mart|boutique|outlet|mall|beautybar|cosmeticsgh|skincarestore|enterprise)/;
const SHOP_POST = /\b\d+(\.\d+)? ?(ml|oz|fl oz|g)\b/;
const REVIEWISH = /\b(review|tried|try|trying|test|tested|honest|thoughts|opinion|worth|use|using|vs|demo|first impression)\b/;

/**
 * Why a found video isn't worth showing, or null if it is.
 * (Applies to every video, including ones added by hand: a hand-picked video in another language
 * is still not useful here.)
 */
export function notApplicable(c: Candidate, segment = false): string | null {
  const t = norm(`${c.title} ${c.platform === 'TikTok' ? c.description : ''}`);
  const who = norm(c.creator).replace(/ /g, '');
  if (RETAILERS.test(who) || RETAILERS.test(norm(c.creatorId).replace(/ /g, ''))) return 'a store’s account';
  if (c.platform === 'TikTok' && SHOP_ACCOUNT.test(norm(c.creatorId).replace(/ /g, ''))) return 'a shop’s account';
  if (LANGUAGE_NOTE.test(c.title.toLowerCase()) || NOT_ENGLISH.test(t) || OTHER_SCRIPT.test(c.title)) return 'not in English';
  if (ROUNDUP.test(norm(c.title)) && !segment) return 'a roundup of many products';
  if (c.platform === 'TikTok' && /\bmy\b.{0,30}\broutine\b/.test(norm(c.title))) return 'a routine with many products';
  if (c.platform === 'TikTok' && SHOP_POST.test(norm(c.title)) && !REVIEWISH.test(norm(c.title))) return 'a shop listing';
  // Hardly anyone engaged with it: on YouTube that's usually a low-effort upload.
  if (c.platform === 'YouTube' && c.likes != null && c.likes < 20) return 'very few likes';
  return null;
}

// ---- what kind of video ----

const HOWTO = /\b(how to|how i use|ways? to use|tutorial|routine|apply|application|layer(ing)?)\b/;
const COMPARISON = /\b(vs|versus|compared?|comparison|dupes?|alternatives?|better than|cheaper than)\b/;
const LONG_TERM = /\b(\d+ (days?|weeks?|months?)|after (a|one|two|three|\d+) (week|month)|long term|update|still using|repurchase|empties|empty)\b/;
const CRITICAL = /\b(not worth|dont buy|do not buy|disappoint\w*|overrated|overhyped|worst|regret|broke me out|(gave|giving|gives) me (breakouts?|acne)|caused (breakouts?|acne)|not for me|dont recommend|wouldnt recommend|do not recommend|stop using|returned it|waste of money|scam|white cast test failed|pilled|pilling)\b/;
// How a creator describes themselves on their channel page.
// How a creator describes themselves on their channel page: the profession has to be about them
// ("I'm a licensed esthetician", "run by a board-certified dermatologist", "PharmD"), not a mention
// ("speak with your dermatologist", "a dermatologist-recommended cream").
const PROFESSION = '(dermatologist|derm|esthetician|aesthetician|pharmacist|cosmetic chemist|cosmetic scientist|skin ?care chemist)';
const EXPERT_ABOUT = new RegExp(
  [
    `\\bboard certified (dermatologist|derm)`,
    `\\b(i am|im|i m|as|is|run by|from) (an? |your )?([a-z-]+ ){0,3}${PROFESSION}\\b(?! (recommended|approved|tested|favorite|favourite|picks?))`,
    `(^| )an? ([a-z-]+ ){0,3}${PROFESSION} (who|that|with|and|based|in)\\b`,
    `\\b(licensed|medical|master) (medical )?a?esthetician\\b`,
    `\\ba?esthetician \\d+\\+? ?(yrs|years)`,
    `\\b(faad|pharmd|doctor of pharmacy)\\b`,
  ].join('|'),
);
const NOT_EXPERT = /\b(not a (dermatologist|doctor|medical professional|derm|esthetician)|no medical)\b/;

export function tagsOf(c: Candidate): { type: Video['type']; tags: VideoTag[] } {
  const t = norm(`${c.title} ${c.platform === 'TikTok' ? c.description : ''}`);
  const tags: VideoTag[] = [];
  // Expert: from how the creator describes themselves (channel about / name), not from the title,
  // since "dermatologist reacts" videos are often made by non-dermatologists.
  const name = norm(c.creator);
  const about = norm(c.channelAbout ?? '');
  // In a name, only unambiguous signs count: "MD", "FAAD" or "derm" (a bare "Dr" can be any doctorate).
  const nameSaysExpert = /(^| )(md|faad)( |$)/.test(name) || /md$/.test(name.replace(/ /g, '')) || name.replace(/ /g, '').includes('derm');
  if (!NOT_EXPERT.test(about) && (nameSaysExpert || EXPERT_ABOUT.test(about))) tags.push('expert');
  if (CRITICAL.test(t)) tags.push('critical');
  if (COMPARISON.test(t)) tags.push('comparison');
  if (LONG_TERM.test(t)) tags.push('long-term');
  const type: Video['type'] = HOWTO.test(t) && !/\breview\b/.test(t) ? 'howto' : 'review';
  return { type, tags };
}

// ---- sponsorship, from evidence only ----

const NOT_SPONSORED = /\b(not sponsored|non sponsored|nonsponsored|unsponsored|notsponsored|nonpaid( review)?|not an ad|not a paid|no(t)? paid partnership|no one paid me|nobody paid me|(bought|purchased) (it|this|them) (myself|with my own money)|i (bought|purchased|paid for) (it|this|them) (myself|with my own money)|(was|were) (bought|purchased) by me|(bought|purchased) (it |this |them )?with my own money|i paid for (it|this|them)( myself)?)\b/;
// "NeutrogenaPartner" / "LaRochePosayPartner" without the #.
const SPONSORED_EXTRA = /\b[A-Za-z]{3,}Partner\b/;
// An uppercase "PR" on its own in a TikTok caption ("~PR"), but not "PR inquiries: email…".
const PR_MARK = /(^|[\s~(\[|#*])PR(?!\s*(\/|inquir|enquir|contact|request|email|@))($|[\s)\]|,.!~*:])/;
const SPONSORED = /(#ad\b|#ads\b|#sponsored|#partner\b|#\w*partner\b|#gifted|#pr\b|\bsponsored by\b|\bthis video is sponsored\b|\bpaid partnership\b|\bpaid promotion\b|\bin partnership with\b|\bpartnered with\b|\bthanks? (you )?(to )?.{1,40}? for (sponsoring|partnering)\b|\bfor sponsoring (this|today)|\bgifted\b|\bpr package\b|\bsent (to )?me\b|\bc\/o\b|\bbrought to you by\b|\bambassador\b|\bcomplimentary\b|\bin exchange for\b)/i;
const AFFILIATE = /(\baffiliate\b|\bcommission\b|\buse (my )?code\b|\bdiscount code\b|\bamzn\.to\b|\bliketk\.it\b|\bshopmy\b|\bshop\.ltk\b|\bltk\b|\bskimlinks\b|\bshareasale\b)/i;

// The brand's own account: its name is the brand plus, at most, words like "US" or "Official".
const BRAND_EXTRA = new Set([
  'official', 'us', 'usa', 'uk', 'ca', 'global', 'inc', 'skincare', 'skin', 'care', 'beauty', 'cosmetics', 'brand', 'hq', 'team',
  // regional accounts
  'canada', 'singapore', 'india', 'australia', 'au', 'nz', 'ireland', 'philippines', 'ph', 'malaysia', 'my', 'sg', 'thailand', 'indonesia',
  'uae', 'mena', 'middle', 'east', 'europe', 'eu', 'france', 'fr', 'germany', 'de', 'spain', 'es', 'italia', 'italy', 'it', 'mexico', 'mx',
  'brasil', 'brazil', 'br', 'latam', 'japan', 'jp', 'korea', 'kr', 'china', 'cn', 'hk', 'taiwan', 'tw', 'vietnam', 'vn', 'nigeria', 'ng',
  'south', 'africa', 'za', 'pakistan', 'pk', 'turkey', 'tr', 'poland', 'pl', 'netherlands', 'nl', 'sweden', 'se', 'arabia', 'ksa',
]);
export function isBrandChannel(c: Pick<Candidate, 'creator' | 'creatorId'>, brand: string, aliases: string[] = []): boolean {
  if ([c.creator, c.creatorId].some((who) => aliases.some((a) => norm(who).replace(/ /g, '') === norm(a).replace(/ /g, '')))) return true;
  // "Peach & Lily" → also "Peach and Lily" (accounts often spell the "&" out).
  if (/&/.test(brand) && isBrandChannel(c, brand.replace(/&/g, 'and'), aliases)) return true;
  const b = norm(brand).replace(/ /g, '');
  if (b.length < 3) return false;
  return [c.creator, c.creatorId].some((who) => {
    const n = norm(who);
    // "La Roche-Posay USA" / "larocheposayus" / "CeraVe Official": the brand, then only allowed extra words.
    const flat = n.replace(/ /g, '');
    if (flat === b) return true;
    if (flat.startsWith(b) && BRAND_EXTRA.has(flat.slice(b.length))) return true;
    const bw = norm(brand).split(' ');
    const nw = n.split(' ');
    return nw.length > bw.length && bw.every((w, i) => nw[i] === w) && nw.slice(bw.length).every((w) => BRAND_EXTRA.has(w));
  });
}

export function sponsorshipOf(c: Candidate, brand: string, aliases: string[] = []): { sponsored: boolean | null; affiliate: boolean; reason: string } {
  const text = `${c.title}\n${c.description}`;
  const said = norm(text);
  // Remove the "not sponsored" statement first, so its word "sponsored" isn't read as a disclosure.
  const withoutDenial = text.replace(new RegExp(NOT_SPONSORED.source, 'gi'), ' ');
  const affiliate = AFFILIATE.test(text);
  if (c.paidPromotion) return { sponsored: true, affiliate, reason: 'YouTube shows a “paid promotion” label on this video.' };
  if (isBrandChannel(c, brand, aliases)) return { sponsored: true, affiliate, reason: `Posted by ${brand}’s own account.` };
  if (c.platform === 'TikTok' && /^\s*(ad|sponsored|paid partnership)\b/i.test(c.title)) return { sponsored: true, affiliate, reason: 'TikTok shows it as an ad.' };
  const m = withoutDenial.match(SPONSORED) ?? withoutDenial.match(SPONSORED_EXTRA) ?? (c.platform === 'TikTok' ? withoutDenial.match(PR_MARK) : null);
  if (m) return { sponsored: true, affiliate, reason: `The ${c.platform === 'TikTok' ? 'caption' : 'description'} says “${m[0].trim()}”.` };
  if (NOT_SPONSORED.test(said)) return { sponsored: false, affiliate, reason: 'The creator says it isn’t sponsored.' }; // affiliate links are shown separately
  return { sponsored: null, affiliate, reason: 'No sponsorship statement found, so we can’t say either way.' };
}

// ---- ranking ----

const log = (n?: number | null) => Math.log10((n ?? 0) + 1);

export function scoreOf(c: Candidate, sponsored: boolean | null, brandOwned: boolean, now = new Date()): number {
  let s = 0;
  if (c.platform === 'YouTube') {
    // People's own signals, strongest first: likes, comments, views.
    s += 1.3 * log(c.likes) + 0.8 * log(c.comments) + 0.35 * log(c.views);
    if (c.views && c.likes) s += Math.min(1, (c.likes / c.views) * 25); // well liked for its audience
    if (c.durationSec !== undefined) {
      if (c.durationSec < 25) s -= 0.6; // too short to say much
      if (c.durationSec > 45 * 60) s -= 0.6; // hour-long hauls
    }
  } else {
    // TikTok: no like counts through legitimate access, so use where search ranked it.
    s += 4.2 - 0.25 * Math.min(c.searchRank ?? 8, 12);
  }
  if (c.publishedAt) {
    const years = (now.getTime() - new Date(c.publishedAt).getTime()) / (365 * 864e5);
    if (years > 4) s -= Math.min(1, (years - 4) * 0.3); // formulas change
  }
  if (sponsored === true) s -= 1.2;
  if (brandOwned) s -= 1.5;
  return Math.round(s * 100) / 100;
}

// ---- choosing a varied list ----

export type SelectOptions = {
  max?: number; // how many to keep
  maxSponsored?: number;
  maxPerPlatform?: { YouTube: number; TikTok: number };
  now?: Date;
  checkedAt?: string; // YYYY-MM-DD, stored with the YouTube numbers (they must be refreshed within 30 days)
};

export function selectVideos(candidates: Candidate[], p: Pick<Product, 'brand' | 'name'>, rules: Rules = {}, opts: SelectOptions = {}): Picked[] {
  // TikTok first: short, and what people swipe through. YouTube for the longer, deeper looks.
  const max = opts.max ?? 12;
  const maxSponsored = opts.maxSponsored ?? 3;
  const perPlatform = opts.maxPerPlatform ?? { YouTube: 4, TikTok: 8 };
  const now = opts.now ?? new Date();

  // One entry per video (the same video can come back from several searches).
  // When a video was already checked by hand, that copy wins over a search result's shorter snippet.
  const byId = new Map<string, Candidate>();
  for (const c of candidates) {
    const key = `${c.platform}:${c.videoId}`;
    const had = byId.get(key);
    if (!had || (!had.preset && c.preset) || (!had.preset && !c.preset && c.description.length > had.description.length)) byId.set(key, c);
  }
  const unique = [...byId.values()];

  // Where in a YouTube video the product comes up, from its chapters ("4:12 CeraVe Hydrating Cleanser").
  const segmentOf = (c: Candidate) => c.chapters?.find((ch) => namesProduct(ch.label, p, { ...rules, mustAny: undefined }));

  const scored = unique
    .map((c) => {
      // The title must name the product. (A TikTok caption snippet often mentions other products in
      // passing; only a TikTok with no real title of its own is judged by its caption.)
      const titleNames = namesProduct(c.platform === 'TikTok' && genericTitle(c.title) ? c.description : c.title, p, rules);
      // A video whose title doesn't name the product can still count when one of its chapters does:
      // it then starts at that chapter (e.g. a roundup that includes the product).
      const segment = !titleNames ? segmentOf(c) : undefined;
      return { c, ok: !!c.preset || titleNames || !!segment, segment };
    })
    .filter((x) => x.ok && !notApplicable(x.c, !!x.segment))
    .map(({ c, segment }) => {
      const brandOwned = isBrandChannel(c, p.brand, rules.brandAccounts);
      const found = sponsorshipOf(c, p.brand, rules.brandAccounts);
      const sp = c.preset
        ? { sponsored: c.preset.sponsored, affiliate: found.affiliate, reason: c.preset.sponsorReason ?? (c.preset.sponsored === true ? 'Disclosed in the caption, or posted by the brand.' : c.preset.sponsored === false ? 'The creator says it isn’t sponsored.' : found.reason) }
        : found;
      const auto = tagsOf(c);
      const type = c.preset?.type ?? auto.type;
      const tags = [...new Set([...(c.preset?.tags ?? []), ...auto.tags])];
      return { c, brandOwned, sp, type, tags, segment, score: scoreOf(c, sp.sponsored, brandOwned, now) };
    })
    .sort((a, b) => b.score - a.score);

  const picked: typeof scored = [];
  const creators = new Set<string>();
  const count = { sponsored: 0, brand: 0, YouTube: 0, TikTok: 0 };
  const fits = (x: (typeof scored)[number]) =>
    !creators.has(`${x.c.platform}:${x.c.creatorId.toLowerCase()}`) &&
    !(x.sp.sponsored === true && count.sponsored >= maxSponsored) &&
    !(x.brandOwned && count.brand >= 1) &&
    count[x.c.platform] < perPlatform[x.c.platform];
  const take = (x: (typeof scored)[number]) => {
    picked.push(x);
    creators.add(`${x.c.platform}:${x.c.creatorId.toLowerCase()}`);
    if (x.sp.sponsored === true) count.sponsored++;
    if (x.brandOwned) count.brand++;
    count[x.c.platform]++;
  };

  // First the best video of each kind, so honest criticism, experts and tutorials always get a place.
  const kinds: ((x: (typeof scored)[number]) => boolean)[] = [
    (x) => x.type === 'review' && x.sp.sponsored !== true,
    (x) => x.tags.includes('critical'),
    (x) => x.tags.includes('expert'),
    (x) => x.type === 'howto',
    (x) => x.tags.includes('comparison'),
    (x) => x.tags.includes('long-term'),
    (x) => x.c.platform === 'TikTok',
  ];
  for (const kind of kinds) {
    if (picked.length >= max) break;
    const x = scored.find((y) => !picked.includes(y) && kind(y) && fits(y));
    if (x) take(x);
  }
  // Then the rest, best first.
  for (const x of scored) {
    if (picked.length >= max) break;
    if (!picked.includes(x) && fits(x)) take(x);
  }

  return picked
    .sort((a, b) => (a.c.platform === b.c.platform ? b.score - a.score : a.c.platform === 'TikTok' ? -1 : 1))
    .map(({ c, sp, type, tags, score, brandOwned, segment }) => ({
      platform: c.platform,
      videoId: c.videoId,
      url: c.url,
      title: c.title,
      creator: c.creator,
      type,
      sponsored: sp.sponsored,
      sponsorReason: sp.reason,
      affiliate: sp.affiliate || undefined,
      // The brand's own video isn't an independent expert opinion, whoever presents it.
      tags: brandOwned ? [...new Set([...tags.filter((t) => t !== 'expert'), 'brand' as VideoTag])] : tags,
      thumbnail: c.thumbnail,
      channelUrl: c.channelUrl,
      publishedAt: c.publishedAt,
      durationSec: c.durationSec,
      chapters: c.chapters?.length ? c.chapters : undefined,
      startSec: segment?.t || undefined, // a start at 0:00 says nothing
      views: c.views ?? null,
      likes: c.likes ?? null,
      comments: c.comments ?? null,
      statsCheckedAt: c.platform === 'YouTube' && c.likes != null ? opts.checkedAt : undefined,
      source: c.addedByHand ? 'manual' : c.platform === 'YouTube' ? 'youtube-api' : 'web-search',
      score,
    }));
}

// ---- rules worked out from the catalog ----

const CATEGORY_WORDS: Record<string, string[]> = {
  Cleanser: ['cleanser', 'face wash', 'facewash', 'wash', 'cleansing'],
  Moisturizer: ['moisturizer', 'moisturiser', 'cream', 'lotion', 'gel'],
  Sunscreen: ['sunscreen', 'spf', 'sunblock', 'sun screen'],
};

/**
 * The checks for one product: words from the same brand's other products we list (so a video about
 * the sister product doesn't count), a category word when the name says little on its own, and any
 * hand-written rules on top.
 */
export function rulesFor(p: Pick<Product, 'id' | 'brand' | 'name' | 'category'>, catalog: Pick<Product, 'id' | 'brand' | 'name'>[], extra: Rules = {}): Rules {
  const mine = new Set(productTerms(p).distinct);
  const sisters = catalog.filter((x) => x.id !== p.id && norm(x.brand) === norm(p.brand)).map((x) => ({ brand: x.brand, name: x.name }));
  const mustAny = extra.mustAny ?? (mine.size < 2 ? CATEGORY_WORDS[p.category] : undefined);
  const noSpf = p.category !== 'Sunscreen' && !/\bspf\b/i.test(p.name);
  return { must: extra.must, mustAny, mustNot: extra.mustNot, never: extra.never, noSpf, brandAccounts: extra.brandAccounts, sisters, aliases: extra.aliases };
}
