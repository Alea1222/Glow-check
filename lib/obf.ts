// Open Beauty Facts search (free, community database). Used to suggest products as the user types.
// Rules: only the search is used; results are cached for a short time; photos are shown from
// the Open Beauty Facts site, not copied into the app; the app says where the data came from.

export type ObfSuggestion = {
  code: string;
  name: string;
  brand: string;
  imageUrl: string | null;
};

export const OBF_ATTRIBUTION = 'Product details and photos from Open Beauty Facts';

const ALLOWED_IMAGE_HOST = 'https://images.openbeautyfacts.org/';
const MAX_NAME = 160;
const MAX_BRAND = 80;

/** Turns one raw Open Beauty Facts product into the few fields we show. Returns null when there's no usable name. */
export function toSuggestion(raw: unknown): ObfSuggestion | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  const code = typeof o.code === 'string' ? o.code.trim() : '';
  const name = typeof o.product_name === 'string' ? o.product_name.replace(/\s+/g, ' ').trim().slice(0, MAX_NAME) : '';
  if (!code || !name) return null;
  const brandRaw = typeof o.brands === 'string' ? o.brands : '';
  const brand = brandRaw.split(',')[0].trim().slice(0, MAX_BRAND);
  const img = typeof o.image_front_url === 'string' ? o.image_front_url : '';
  return { code, name, brand, imageUrl: img.startsWith(ALLOWED_IMAGE_HOST) ? img : null };
}

/** Removes repeats (same barcode) and products with no name. */
export function cleanSuggestions(list: unknown[]): ObfSuggestion[] {
  const seen = new Set<string>();
  const out: ObfSuggestion[] = [];
  for (const raw of list) {
    const s = toSuggestion(raw);
    if (!s || seen.has(s.code)) continue;
    seen.add(s.code);
    out.push(s);
  }
  return out;
}

/** A small time-limited cache, so the same search isn't sent again and again. */
export class TimedCache<T> {
  private map = new Map<string, { value: T; at: number }>();
  constructor(private ttlMs: number, private maxEntries: number) {}
  get(key: string, now = Date.now()): T | undefined {
    const hit = this.map.get(key);
    if (!hit) return undefined;
    if (now - hit.at > this.ttlMs) {
      this.map.delete(key);
      return undefined;
    }
    return hit.value;
  }
  set(key: string, value: T, now = Date.now()) {
    if (this.map.size >= this.maxEntries) {
      const oldest = this.map.keys().next().value;
      if (oldest !== undefined) this.map.delete(oldest);
    }
    this.map.set(key, { value, at: now });
  }
}

/** The search address. Only the fields we use are requested. */
export function obfSearchUrl(query: string): string {
  const params = new URLSearchParams({
    search_terms: query,
    search_simple: '1',
    json: '1',
    page_size: '12',
    fields: 'code,product_name,brands,image_front_url',
  });
  return `https://world.openbeautyfacts.org/cgi/search.pl?${params.toString()}`;
}
