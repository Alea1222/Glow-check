'use client';

// Floating Glow Check AI assistant. Talks only to our own /api/chat route; the API key stays on the server.
// Stored in this browser only: a random client ID (for the rate limit) and whether the visitor has seen the notice.

import { useEffect, useState } from 'react';

type Msg = { role: 'user' | 'assistant'; content: string };

const STARTERS = ['How do I add a product to my shelf?', 'What does SPF mean?', 'Is retinol safe to use daily?'];
const ACK_KEY = 'glowcheck:chat-ack';
const CLIENT_KEY = 'glowcheck:chat-client';
const PULSED_KEY = 'glowcheck:chat-pulsed';

function readLocal(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeLocal(key: string, value: string) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Storage blocked (private window, settings): the app still works, the notice just shows again.
  }
}

function clientId(): string | null {
  const existing = readLocal(CLIENT_KEY);
  if (existing) return existing;
  try {
    const id = crypto.randomUUID().replace(/-/g, '');
    writeLocal(CLIENT_KEY, id);
    return id;
  } catch {
    return null;
  }
}

export function ChatWidget() {
  const [open, setOpen] = useState(false);
  const [hovering, setHovering] = useState(false);
  // The button pulses a few times when the site first opens, then stays still for the rest of the visit.
  const [pulse, setPulse] = useState(false);
  useEffect(() => {
    try {
      if (window.sessionStorage.getItem(PULSED_KEY)) return;
      window.sessionStorage.setItem(PULSED_KEY, '1');
    } catch {
      // Storage blocked: pulse once on this page anyway.
    }
    setPulse(true);
    const t = window.setTimeout(() => setPulse(false), 3000);
    return () => window.clearTimeout(t);
  }, []);
  const [acknowledged, setAcknowledged] = useState(() => readLocal(ACK_KEY) === '1');
  const [messages, setMessages] = useState<Msg[]>([]);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [copiedAt, setCopiedAt] = useState<number | null>(null);

  function acknowledge() {
    writeLocal(ACK_KEY, '1');
    setAcknowledged(true);
  }

  function clearChat() {
    setMessages([]);
    setError(null);
    setNotice(null);
  }

  async function send(text: string) {
    const content = text.trim();
    if (!content || busy) return;
    const next: Msg[] = [...messages, { role: 'user', content }];
    setMessages(next);
    setDraft('');
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: next, clientId: clientId() }),
      });
      const data = (await res.json().catch(() => ({}))) as { reply?: string; error?: string; redacted?: boolean };
      if (!res.ok || !data.reply) {
        setError(data.error ?? 'The assistant is unavailable right now.');
      } else {
        setMessages([...next, { role: 'assistant', content: data.reply }]);
        if (data.redacted) setNotice('Some personal details were removed from your message before it was sent.');
      }
    } catch {
      setError('Could not reach the assistant. Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  }

  async function copyForReport(question: string, answer: string) {
    const text = `Question: ${question}\n\nAnswer: ${answer}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedAt(Date.now());
    } catch {
      setError('Could not copy. Select the answer text and copy it manually.');
    }
  }

  return (
    <div className="fixed bottom-[calc(var(--bottom-bar)+var(--bottom-extra)+1rem)] right-4 z-40 transition-[bottom] duration-300 md:bottom-6">
      {open && (
        <div
          role="dialog"
          aria-label="Glow Check AI assistant"
          className="mb-3 flex h-[32rem] w-[min(22rem,calc(100vw-2rem))] flex-col overflow-hidden rounded-2xl border border-line bg-white shadow-xl"
        >
          <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-3">
            <div className="flex items-center gap-2">
              <p className="font-semibold text-ink">Glow Check</p>
              <span className="rounded-full bg-brand-tint px-2 py-0.5 text-[11px] font-semibold text-brand">AI assistant</span>
            </div>
            <div className="flex items-center gap-3 text-sm">
              {acknowledged && messages.length > 0 && (
                <button
                  type="button"
                  onClick={clearChat}
                  title="Clears this chat from your screen only"
                  className="text-muted hover:text-ink"
                >
                  Clear chat
                </button>
              )}
              <button type="button" onClick={() => setOpen(false)} className="text-muted hover:text-ink">
                Close
              </button>
            </div>
          </div>

          {!acknowledged ? (
            <div className="flex flex-1 flex-col justify-between gap-4 overflow-y-auto px-4 py-4 text-sm">
              <div className="space-y-3 text-ink">
                <p className="font-semibold">Before you start</p>
                <ul className="list-disc space-y-2 pl-5 text-muted">
                  <li>You’re chatting with an AI assistant, not a person.</li>
                  <li>
                    Your messages are sent to Hopscotch, an AI gateway, which passes them to an AI model provider to write
                    the answer. Clearing the chat removes it from your screen only.
                  </li>
                  <li>Please don’t share personal details such as your name, email, phone number, address or health information.</li>
                  <li>Answers are general information, not medical advice. For skin concerns, see a dermatologist.</li>
                </ul>
              </div>
              <button
                type="button"
                onClick={acknowledge}
                className="rounded-lg bg-brand px-4 py-2.5 font-semibold text-white hover:bg-brand-dark"
              >
                I understand, start chatting
              </button>
            </div>
          ) : (
            <>
              <div className="flex-1 space-y-3 overflow-y-auto px-4 py-3 text-sm">
                {messages.length === 0 && (
                  <div className="space-y-2">
                    <p className="text-muted">Ask about the site, or about skincare and makeup.</p>
                    {STARTERS.map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => send(s)}
                        className="block w-full rounded-lg bg-soft px-3 py-2 text-left text-ink hover:bg-brand-tint"
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                )}
                {messages.map((m, i) => (
                  <div key={i} className={m.role === 'user' ? 'ml-auto max-w-[85%]' : 'max-w-[85%]'}>
                    <div
                      className={
                        m.role === 'user'
                          ? 'rounded-xl bg-brand px-3 py-2 text-white'
                          : 'rounded-xl bg-soft px-3 py-2 text-ink'
                      }
                    >
                      {m.content}
                    </div>
                    {m.role === 'assistant' && (
                      <button
                        type="button"
                        onClick={() => copyForReport(messages[i - 1]?.content ?? '', m.content)}
                        className="mt-1 text-[11px] text-muted underline hover:text-ink"
                      >
                        Report or copy this answer
                      </button>
                    )}
                  </div>
                ))}
                {copiedAt && (
                  <p className="text-xs text-good">Copied. Paste it into an email or message to the Glow Check team.</p>
                )}
                {notice && <p className="text-xs text-muted">{notice}</p>}
                {busy && <p className="text-muted">Thinking…</p>}
                {error && <p className="text-warn">{error}</p>}
              </div>

              <form
                className="flex gap-2 border-t border-line p-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  send(draft);
                }}
              >
                <input
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  maxLength={1000}
                  placeholder="Type a question…"
                  aria-label="Your question"
                  className="min-w-0 flex-1 rounded-lg border border-line px-3 py-2 text-sm"
                />
                <button
                  type="submit"
                  disabled={busy || !draft.trim()}
                  className="rounded-lg bg-brand px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"
                >
                  Send
                </button>
              </form>
              <p className="border-t border-line px-4 py-2 text-[11px] leading-snug text-muted">
                AI-generated, for general information only. Not medical advice. Check the product page for current details.
              </p>
            </>
          )}
        </div>
      )}

      {hovering && !open && (
        <div
          role="tooltip"
          className="mb-3 ml-auto w-max max-w-[15rem] rounded-2xl rounded-br-sm bg-white px-4 py-2.5 text-sm text-ink shadow-lg ring-1 ring-line"
        >
          <p>
            <span className="font-semibold">Hi, I’m Glow Check’s AI assistant.</span> Ask me about skincare, makeup or the site.
          </p>
        </div>
      )}

      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        onMouseEnter={() => setHovering(true)}
        onMouseLeave={() => setHovering(false)}
        onFocus={() => setHovering(true)}
        onBlur={() => setHovering(false)}
        aria-expanded={open}
        aria-label={open ? 'Close Glow Check AI assistant' : 'Open Glow Check AI assistant'}
        className="group relative ml-auto flex h-16 w-16 items-center justify-center rounded-full bg-gradient-to-br from-brand to-brand-dark text-white shadow-xl transition hover:scale-105"
      >
        {!open && pulse && <span className="absolute inset-0 animate-ping rounded-full bg-brand/30" aria-hidden="true" />}
        {open ? (
          <svg viewBox="0 0 24 24" className="relative h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        ) : (
          <svg viewBox="0 0 24 24" className="relative h-8 w-8" fill="currentColor" aria-hidden="true">
            {/* Sparkle: a four-point star with two small companions. */}
            <path d="M11 3.5l1.9 5.1 5.1 1.9-5.1 1.9L11 17.5l-1.9-5.1L4 10.5l5.1-1.9z" />
            <path d="M18 2.5l.7 1.8 1.8.7-1.8.7L18 7.5l-.7-1.8-1.8-.7 1.8-.7z" />
            <path d="M18.5 14l.5 1.3 1.3.5-1.3.5-.5 1.3-.5-1.3-1.3-.5 1.3-.5z" />
          </svg>
        )}
      </button>
    </div>
  );
}
