// Product suggestions from Open Beauty Facts, for the Add a product search.
// Called from the server so the app doesn't depend on the browser's settings, and results are cached briefly.

import { OBF_ATTRIBUTION, TimedCache, cleanSuggestions, obfSearchUrl, type ObfSuggestion } from '@/lib/obf';

export const dynamic = 'force-dynamic';

const cache = new TimedCache<ObfSuggestion[]>(10 * 60 * 1000, 300);
const MIN = 3;
const MAX = 80;

export async function GET(req: Request) {
  const q = (new URL(req.url).searchParams.get('q') ?? '').replace(/\s+/g, ' ').trim();
  if (q.length < MIN || q.length > MAX) {
    return Response.json({ results: [], attribution: OBF_ATTRIBUTION });
  }
  const key = q.toLowerCase();
  const hit = cache.get(key);
  if (hit) return Response.json({ results: hit, attribution: OBF_ATTRIBUTION });

  try {
    const res = await fetch(obfSearchUrl(q), {
      headers: { 'User-Agent': 'GlowCheck/0.1 (product suggestions)', Accept: 'application/json' },
      signal: AbortSignal.timeout(8000),
      cache: 'no-store',
    });
    if (!res.ok) throw new Error(`Open Beauty Facts answered ${res.status}`);
    const data = (await res.json()) as { products?: unknown[] };
    const results = cleanSuggestions(Array.isArray(data.products) ? data.products : []);
    cache.set(key, results);
    return Response.json({ results, attribution: OBF_ATTRIBUTION });
  } catch {
    // Unavailable: say so, but don't break the search.
    return Response.json({ results: [], attribution: OBF_ATTRIBUTION, unavailable: true }, { status: 200 });
  }
}
