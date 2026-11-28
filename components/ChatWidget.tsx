'use client';

// Floating Glow Check assistant. Talks only to our own /api/chat route; the API key stays on the server.

import { useState } from 'react';

type Msg = { role: 'user' | 'assistant'; content: string };

const STARTERS = ['How do I add a product to my shelf?', 'What does SPF mean?', 'Is retinol safe to use daily?'];

export function ChatWidget() {
  const [open, setOpen] = useState(false);
  // The hello bubble shows while the pointer is over the button (or the button has keyboard focus).
  const [hovering, setHovering] = useState(false);
  const [messages, setMessages] = useState<Msg[]>([]);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function send(text: string) {
    const content = text.trim();
    if (!content || busy) return;
    const next: Msg[] = [...messages, { role: 'user', content }];
    setMessages(next);
    setDraft('');
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: next }),
      });
      const data = (await res.json().catch(() => ({}))) as { reply?: string; error?: string };
      if (!res.ok || !data.reply) {
        setError(data.error ?? 'The assistant is unavailable right now.');
      } else {
        setMessages([...next, { role: 'assistant', content: data.reply }]);
      }
    } catch {
      setError('Could not reach the assistant. Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed bottom-20 right-4 z-40 md:bottom-6">
      {open && (
        <div
          role="dialog"
          aria-label="Glow Check assistant"
          className="mb-3 flex h-[28rem] w-[min(22rem,calc(100vw-2rem))] flex-col overflow-hidden rounded-2xl border border-line bg-white shadow-xl"
        >
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <p className="font-semibold text-ink">Glow Check assistant</p>
            <button type="button" onClick={() => setOpen(false)} className="text-sm text-muted hover:text-ink">
              Close
            </button>
          </div>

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
              <div
                key={i}
                className={m.role === 'user' ? 'ml-auto max-w-[85%] rounded-xl bg-brand px-3 py-2 text-white' : 'max-w-[85%] rounded-xl bg-soft px-3 py-2 text-ink'}
              >
                {m.content}
              </div>
            ))}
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
        </div>
      )}

      {hovering && !open && (
        <div
          role="tooltip"
          className="mb-3 ml-auto w-max max-w-[15rem] rounded-2xl rounded-br-sm bg-white px-4 py-2.5 text-sm text-ink shadow-lg ring-1 ring-line"
        >
          <p>
            <span className="font-semibold">Hi, I'm Glow Check’s assistant.</span> Ask me about skincare, makeup or the site.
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
        aria-label={open ? 'Close Glow Check assistant' : 'Open Glow Check assistant'}
        className="group relative ml-auto flex h-16 w-16 items-center justify-center rounded-full bg-gradient-to-br from-brand to-brand-dark text-white shadow-xl transition hover:scale-105"
      >
        {!open && <span className="absolute inset-0 animate-ping rounded-full bg-brand/30" aria-hidden="true" />}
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
