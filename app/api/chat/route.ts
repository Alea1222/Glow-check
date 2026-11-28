// Glow Check AI assistant. Runs on the server so HOPSCOTCH_API_KEY never reaches the browser.
// Hopscotch is OpenAI-compatible: POST {base}/chat/completions with a Bearer key.
// Messages are sent to Hopscotch, which passes them to the model provider. Nothing is written to a database or log.

import { getAllProducts } from '@/lib/data';
import {
  MEDICAL_NOTE,
  SAFE_FALLBACK,
  SUPPORT_REPLY,
  SYSTEM_PROMPT,
  catalogFacts,
  checkReply,
  cleanMessages,
  isAppearanceInsecurity,
  needsMedicalNote,
} from '@/lib/chatSafety';
import { chatLimiter, validClientId } from '@/lib/chatLimits';

export const dynamic = 'force-dynamic';

const BASE_URL = process.env.HOPSCOTCH_BASE_URL || 'https://api.hopscotchlabs.ai/v1';

export async function POST(req: Request) {
  const apiKey = process.env.HOPSCOTCH_API_KEY;
  const model = process.env.HOPSCOTCH_MODEL;
  if (!apiKey || !model) {
    // Not configured yet: say so without revealing anything about the key.
    return Response.json({ error: 'The assistant is not set up yet.' }, { status: 503 });
  }

  let body: { messages?: unknown; clientId?: unknown };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return Response.json({ error: 'Invalid request.' }, { status: 400 });
  }
  const cleaned = cleanMessages(body?.messages);
  if (!cleaned) return Response.json({ error: 'Invalid request.' }, { status: 400 });

  const limit = chatLimiter.check(validClientId(body.clientId) ? body.clientId : null);
  if (!limit.ok) {
    const message =
      limit.reason === 'client'
        ? 'You have reached the chat limit for now. Please try again later.'
        : 'The assistant is busy right now. Please try again later.';
    return Response.json({ error: message }, { status: 429 });
  }

  const { messages, redacted } = cleaned;
  const question = messages.at(-1)?.content ?? '';
  if (isAppearanceInsecurity(question)) {
    return Response.json({ reply: SUPPORT_REPLY, redacted, withheld: false });
  }
  const products = await getAllProducts();
  const facts = catalogFacts(question, products);

  const system = `${SYSTEM_PROMPT}\n\nGlow Check catalog data for this question (use only this for product details):\n${facts.text}`;

  try {
    const res = await fetch(`${BASE_URL}/chat/completions`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        messages: [{ role: 'system', content: system }, ...messages],
        max_tokens: 400,
      }),
      signal: AbortSignal.timeout(20000),
      cache: 'no-store',
    });
    if (!res.ok) {
      // Log only the status code, never headers, the key or message text.
      console.warn(`Hopscotch chat request failed with status ${res.status}`);
      return Response.json({ error: 'The assistant is unavailable right now.' }, { status: 502 });
    }
    const data = (await res.json()) as { choices?: { message?: { content?: string } }[] };
    const raw = data.choices?.[0]?.message?.content?.trim();
    if (!raw) return Response.json({ error: 'The assistant is unavailable right now.' }, { status: 502 });

    // Enforce the rules in code: unsafe or unsupported replies are replaced, not shown.
    const check = checkReply(raw, products);
    let reply = check.ok ? raw : SAFE_FALLBACK;
    if (!check.ok) console.warn(`Chat reply withheld: ${check.issues.join(', ')}`);
    if (needsMedicalNote(question)) reply = `${reply}\n\n${MEDICAL_NOTE}`;

    return Response.json({ reply, redacted, withheld: !check.ok });
  } catch {
    console.warn('Hopscotch chat request errored');
    return Response.json({ error: 'The assistant is unavailable right now.' }, { status: 502 });
  }
}
