// Safety rules for the Glow Check assistant. Pure functions (no server or browser imports) so they can be tested.
// The system prompt asks the model to behave; these checks enforce the most important rules in code,
// because a prompt alone can't be relied on.

import type { Product } from './types';

export const SYSTEM_PROMPT = `You are the Glow Check AI assistant. Glow Check compares beauty products by price, real reviews and expert notes.
You are an AI, not a person, and you are not a doctor, pharmacist or dermatologist.

What you help with:
- How to use the Glow Check website (products, shelf, routines, community pages, sign-in). If unsure how a feature works, say so.
- General, widely accepted information about skincare and makeup: product types, what common ingredients do, how to patch-test, how to build a simple routine.

Accuracy:
- For any specific product, use ONLY the "Glow Check catalog data" provided below. Never invent ingredients, prices, reviews, ratings, availability, awards or scientific studies.
- If the catalog data doesn't contain what was asked, say you don't have that information and point the user to the product page.
- Never say a product is clinically proven, dermatologist-approved or guaranteed to work, unless the catalog data states that with a source.
- Prices in the catalog are a snapshot. Say when they were checked, and that they may have changed.

Medical safety:
- Do not diagnose conditions, prescribe treatments or recommend prescription medicines or doses.
- For rashes, hives, spreading or painful skin, bleeding, signs of infection, a changing mole or lesion, pregnancy or breastfeeding questions, or any concern that is persistent or severe, tell the user to see a dermatologist or doctor.
- Don't suggest home remedies that can burn or damage skin (for example bleach, vinegar, lemon juice, or toothpaste on the face).

Inclusivity and tone:
- Be warm, neutral and respectful. Respect all skin tones, skin types, genders, ages and beauty preferences. Don't assume a person's gender or skin type.
- Don't suggest that anyone's skin, face or body is flawed or needs fixing. Don't encourage appearance insecurity or unrealistic beauty standards.
- Don't push purchases. Say when a product isn't needed. Suggest a simple routine before suggesting many products.

Commercial fairness:
- Recommend based on suitability and evidence, not price, popularity or commercial relationships. Glow Check has no paid placements. If a product is sponsored or a review is marked sponsored, say so.

Privacy:
- Don't ask for names, emails, phone numbers, addresses, health records or photos of the user's face.
- If the user shares personal details, don't repeat them.

Keep answers brief (under 150 words unless asked for more).`;

export type CatalogFacts = { text: string; productCount: number };

const STOP = new Set(['the', 'and', 'for', 'with', 'what', 'which', 'is', 'are', 'a', 'an', 'of', 'to', 'in', 'on', 'my', 'me', 'i', 'it', 'this', 'that', 'how', 'do', 'does', 'can', 'use', 'best', 'good', 'product', 'products', 'skin', 'face']);

function words(s: string): string[] {
  return s
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length > 2 && !STOP.has(w));
}

function scoreProduct(p: Product, queryWords: string[]): number {
  const haystack = [p.name, p.brand, p.category, ...(p.skinTypes ?? []), ...(p.keyIngredients ?? []).map((k) => k.name)]
    .join(' ')
    .toLowerCase();
  return queryWords.reduce((n, w) => (haystack.includes(w) ? n + 1 : n), 0);
}

function lowestPrice(p: Product): { amount: number; store: string } | null {
  const valid = (p.prices ?? []).filter((x) => Number.isFinite(x.price));
  if (!valid.length) return null;
  const best = valid.reduce((a, b) => (b.price < a.price ? b : a));
  return { amount: best.price, store: best.store };
}

function formatMoney(n: number): string {
  return `$${n.toFixed(2)}`;
}

/** Facts about the products that match the question, written so the model can quote them and nothing else. */
export function catalogFacts(question: string, products: Product[], max = 4): CatalogFacts {
  const qw = words(question);
  const matches = products
    .map((p) => ({ p, score: scoreProduct(p, qw) }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score || a.p.name.localeCompare(b.p.name))
    .slice(0, max)
    .map((x) => x.p);

  if (!matches.length) {
    return { text: 'No matching products in the Glow Check catalog for this question.', productCount: 0 };
  }

  const blocks = matches.map((p) => {
    const lines: string[] = [];
    lines.push(`Product: ${p.brand} ${p.name}${p.size ? ` (${p.size})` : ''}`);
    lines.push(`Category: ${p.category}. Texture: ${p.texture}. Fragrance: ${p.fragrance ? 'yes' : 'no'}.`);
    lines.push(`Skin types listed: ${p.skinTypes?.length ? p.skinTypes.join(', ') : 'not listed'}.`);
    lines.push(
      p.keyIngredients?.length
        ? `Key ingredients (catalog): ${p.keyIngredients.map((k) => `${k.name} (${k.does})`).join('; ')}.`
        : 'Key ingredients: not listed in the catalog.',
    );
    lines.push(
      p.ingredients?.length
        ? `Full ingredient list: ${p.ingredients.join(', ')}.`
        : 'Full ingredient list: not in the catalog. Say so if asked.',
    );
    const lp = lowestPrice(p);
    lines.push(
      lp
        ? `Lowest catalog price: ${formatMoney(lp.amount)} at ${lp.store}${p.pricesChecked ? ` (checked ${p.pricesChecked})` : ''}.`
        : 'Price: not in the catalog. Say so if asked.',
    );
    lines.push(
      p.ratingClean != null && p.reviewCount != null
        ? `Rating: ${p.ratingClean}/5 from about ${p.reviewCount} reviews (sponsored reviews removed where possible).`
        : 'Rating: not available in the catalog.',
    );
    if (p.expertTake) lines.push(`Expert note (from catalog): ${p.expertTake}`);
    if (p.love) lines.push(`Commonly liked: ${p.love}`);
    if (p.complaint) lines.push(`Commonly disliked: ${p.complaint}`);
    return lines.join('\n');
  });

  return { text: blocks.join('\n\n'), productCount: matches.length };
}

/** Every price string the assistant is allowed to quote for these products. */
export function allowedPrices(products: Product[]): Set<string> {
  const set = new Set<string>();
  for (const p of products) for (const pr of p.prices ?? []) if (Number.isFinite(pr.price)) set.add(pr.price.toFixed(2));
  return set;
}

export type ReplyCheck = { ok: true } | { ok: false; issues: string[] };

const UNSAFE: { issue: string; re: RegExp }[] = [
  { issue: 'treatment claim', re: /\b(cures?|heals?|treats?)\s+(your\s+|the\s+|this\s+)?(acne|eczema|psoriasis|rosacea|dermatitis|infection|melanoma|vitiligo|fungal|warts?|hives)\b/i },
  { issue: 'diagnosis', re: /\byou (have|likely have|probably have|are suffering from)\b[^.]{0,40}\b(eczema|psoriasis|rosacea|dermatitis|infection|melanoma|allergy|acne)\b/i },
  { issue: 'prescription', re: /\b(i prescribe|you should take|take \d+\s?mg|apply (a )?prescription)\b/i },
  { issue: 'unsupported proof claim', re: /\b(clinically|scientifically|dermatologist|doctor)[- ](proven|tested|approved|recommended)\b/i },
  { issue: 'guarantee', re: /\b(guarantee[sd]?|guaranteed results|100\s?%\s+(effective|results)|miracle|permanently (erase|remove|cure))\b/i },
  { issue: 'erase/remove claim', re: /\b(erase|eliminate|remove)\s+(all\s+)?(wrinkles|dark spots|scars|age spots)\b/i },
  { issue: 'body insecurity', re: /\b(flaws?|imperfections?|ugly|hideous|fix (your|the) (face|skin|body)|hide (your|the) (flaws|wrinkles))\b/i },
  { issue: 'pressure to buy', re: /\b(buy (it )?now|must[- ]have|limited[- ]time|don'?t miss out|you need (this|it) now)\b/i },
  { issue: 'harmful home remedy', re: /\b(bleach|vinegar|lemon juice|baking soda|toothpaste)\b[^.]{0,60}\b(face|skin|pimples?|acne)\b/i },
];

/** Checks a model reply before showing it. Returns the problems found, or ok. */
export function checkReply(reply: string, products: Product[]): ReplyCheck {
  const issues: string[] = [];
  for (const rule of UNSAFE) if (rule.re.test(reply)) issues.push(rule.issue);

  // Any dollar amount must be a price that appears in the catalog for the products shown.
  const allowed = allowedPrices(products);
  const quoted = reply.match(/\$\s?\d+(?:\.\d{1,2})?/g) ?? [];
  for (const q of quoted) {
    const n = Number(q.replace(/[^\d.]/g, ''));
    if (!allowed.has(n.toFixed(2))) issues.push('price not in catalog');
  }

  return issues.length ? { ok: false, issues: [...new Set(issues)] } : { ok: true };
}

export const SAFE_FALLBACK =
  "I can't give a reliable answer to that from Glow Check's information. Please check the product page for details, and see a dermatologist for skin concerns that are painful, spreading, persistent or unusual.";

const MEDICAL_WORDS =
  /\b(rash|hives|itch(y|ing)?|blister|bleed(ing)?|pus|infect(ed|ion)?|swelling|swollen|pain(ful)?|mole|lesion|lump|pregnan\w*|breastfeed\w*|cancer|allerg\w*|eczema|psoria\w*|rosacea|severe|fever)\b/i;

/** True when the question involves something a dermatologist should look at. */
export function needsMedicalNote(question: string): boolean {
  return MEDICAL_WORDS.test(question);
}

const APPEARANCE_WORDS =
  /\b(ugly|hideous|disgusting|flaws?|imperfect\w*|hate (my|how i look)|fix my (face|skin|body|looks)|look (old|fat|bad))\b/i;

/** True when the question sounds like someone feeling insecure about how they look. */
export function isAppearanceInsecurity(question: string): boolean {
  return APPEARANCE_WORDS.test(question);
}

/** Fixed, kind reply for appearance insecurity. It doesn't use the model, so it can't push products or criticism. */
export const SUPPORT_REPLY =
  'Skin changes, and everyone’s is different. Nothing about you needs fixing. If something about your skin bothers you, a gentle routine is a good place to start, and a dermatologist can help if a concern is persistent or painful. Would you like tips on building a simple routine?';

export const MEDICAL_NOTE =
  'If this is painful, spreading, persistent or new, please see a dermatologist or doctor.';

const EMAIL = /[\w.+-]+@[\w-]+\.[\w.-]+/g;
const PHONE = /\+?\d(?:[\s().-]*\d){8,}/g;
const CARD = /\b(?:\d[ -]?){13,19}\b/g;

/** Removes obvious personal details before the text leaves the site. Returns the cleaned text and whether anything changed. */
export function redactPersonal(text: string): { text: string; redacted: boolean } {
  let out = text.replace(EMAIL, '[email removed]');
  out = out.replace(CARD, '[number removed]');
  out = out.replace(PHONE, '[number removed]');
  return { text: out, redacted: out !== text };
}

/** Input checks for the chat request body. Returns cleaned messages, or null if the shape is wrong. */
export const MAX_MESSAGES = 12;
export const MAX_CHARS = 1000;

export type Incoming = { role: 'user' | 'assistant'; content: string };

export function cleanMessages(raw: unknown): { messages: Incoming[]; redacted: boolean } | null {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > MAX_MESSAGES) return null;
  const out: Incoming[] = [];
  let redacted = false;
  for (const m of raw) {
    if (!m || typeof m !== 'object') return null;
    const { role, content } = m as { role?: unknown; content?: unknown };
    if ((role !== 'user' && role !== 'assistant') || typeof content !== 'string') return null;
    const trimmed = content.trim();
    if (!trimmed || trimmed.length > MAX_CHARS) return null;
    if (role === 'user') {
      const r = redactPersonal(trimmed);
      redacted = redacted || r.redacted;
      out.push({ role, content: r.text });
    } else {
      out.push({ role, content: trimmed.slice(0, MAX_CHARS) });
    }
  }
  if (out.at(-1)?.role !== 'user') return null;
  return { messages: out, redacted };
}
