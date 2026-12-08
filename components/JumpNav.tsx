'use client';

// A sticky row of links to the sections of a long page (phones only). The section you are reading
// is underlined, so it's clear where you are on the page.

import { useEffect, useState } from 'react';

export type Jump = { id: string; label: string };

export function JumpNav({ items }: { items: Jump[] }) {
  const [active, setActive] = useState(items[0]?.id);

  useEffect(() => {
    const els = items.map((i) => document.getElementById(i.id)).filter((e): e is HTMLElement => !!e);
    if (!els.length || typeof IntersectionObserver === 'undefined') return;
    // A section counts as "current" while it crosses a line just under the bar.
    const io = new IntersectionObserver(
      (entries) => {
        const hit = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
        if (hit) setActive(hit.target.id);
      },
      { rootMargin: '-56px 0px -70% 0px' },
    );
    els.forEach((e) => io.observe(e));
    return () => io.disconnect();
  }, [items]);

  return (
    <nav aria-label="On this page" className="sticky top-[var(--top-bar)] z-30 border-b transition-[top] duration-300 border-line bg-white/95 backdrop-blur md:hidden">
      <ul className="no-scrollbar flex gap-6 overflow-x-auto px-4">
        {items.map((i) => (
          <li key={i.id} className="shrink-0">
            <a
              href={`#${i.id}`}
              aria-current={active === i.id ? 'true' : undefined}
              className={`block border-b-2 py-3 text-[14px] font-semibold ${active === i.id ? 'border-ink text-ink' : 'border-transparent text-muted'}`}
            >
              {i.label}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
