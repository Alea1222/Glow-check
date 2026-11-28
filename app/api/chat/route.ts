// Glow Check assistant. Runs on the server so HOPSCOTCH_API_KEY never reaches the browser.
// Hopscotch is OpenAI-compatible: POST {base}/chat/completions with a Bearer key.

export const dynamic = 'force-dynamic';

const BASE_URL = process.env.HOPSCOTCH_BASE_URL || 'https://api.hopscotchlabs.ai/v1';
const MAX_MESSAGES = 12;
const MAX_CHARS = 1000;

const SYSTEM_PROMPT =
  'You are a friendly assistant for Glow Check, a beauty website. Answer questions about using the site and about skincare and makeup. Keep answers brief. For medical concerns, suggest seeing a dermatologist. Do not invent prices or product details.';

// Simple per-visitor limit to keep API costs predictable. In-memory, so it resets on server restart.
const hits = new Map<string, { count: number; reset: number }>();
const LIMIT = 30;
const WINDOW_MS = 60 * 60 * 1000;

function overLimit(ip: string): boolean {
  const now = Date.now();
  const entry = hits.get(ip);
  if (!entry || entry.reset < now) {
    hits.set(ip, { count: 1, reset: now + WINDOW_MS });
    return false;
  }
  entry.count += 1;
  return entry.count > LIMIT;
}

type Incoming = { role: 'user' | 'assistant'; content: string };

function cleanMessages(raw: unknown): Incoming[] | null {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > MAX_MESSAGES) return null;
  const out: Incoming[] = [];
  for (const m of raw) {
    if (!m || typeof m !== 'object') return null;
    const { role, content } = m as { role?: unknown; content?: unknown };
    if ((role !== 'user' && role !== 'assistant') || typeof content !== 'string') return null;
    const text = content.trim();
    if (!text || text.length > MAX_CHARS) return null;
    out.push({ role, content: text });
  }
  return out.at(-1)?.role === 'user' ? out : null;
}

export async function POST(req: Request) {
  const apiKey = process.env.HOPSCOTCH_API_KEY;
  const model = process.env.HOPSCOTCH_MODEL;
  if (!apiKey || !model) {
    // Not configured yet: say so without revealing anything about the key.
    return Response.json({ error: 'The assistant is not set up yet.' }, { status: 503 });
  }

  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'local';
  if (overLimit(ip)) {
    return Response.json({ error: 'You have reached the chat limit for now. Please try again later.' }, { status: 429 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: 'Invalid request.' }, { status: 400 });
  }
  const messages = cleanMessages((body as { messages?: unknown })?.messages);
  if (!messages) return Response.json({ error: 'Invalid request.' }, { status: 400 });

  try {
    const res = await fetch(`${BASE_URL}/chat/completions`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        messages: [{ role: 'system', content: SYSTEM_PROMPT }, ...messages],
        max_tokens: 400,
      }),
      signal: AbortSignal.timeout(20000),
      cache: 'no-store',
    });
    if (!res.ok) {
      // Log only the status code, never headers or the key.
      console.warn(`Hopscotch chat request failed with status ${res.status}`);
      return Response.json({ error: 'The assistant is unavailable right now.' }, { status: 502 });
    }
    const data = (await res.json()) as { choices?: { message?: { content?: string } }[] };
    const reply = data.choices?.[0]?.message?.content?.trim();
    if (!reply) return Response.json({ error: 'The assistant is unavailable right now.' }, { status: 502 });
    return Response.json({ reply });
  } catch {
    console.warn('Hopscotch chat request errored');
    return Response.json({ error: 'The assistant is unavailable right now.' }, { status: 502 });
  }
}
