'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState } from 'react';
import { SearchIcon, ShelfIcon, SunMoonIcon, UserIcon } from './Icons';
import { HOME_SECTIONS } from './home/exploreSectionList';

const HIDE_ON = ['/', '/login', '/onboarding', '/onboarding/done'];

const TABS = [
  { href: '/home', label: 'Explore', Icon: SearchIcon, match: ['/home', '/c/', '/p/', '/compare', '/how-we-score'] },
  { href: '/saved', label: 'Shelf', Icon: ShelfIcon, match: ['/saved'] },
  { href: '/community', label: 'Community', Icon: UserIcon, match: ['/community'] },
  { href: '/routine', label: 'Routine', Icon: SunMoonIcon, match: ['/routine'] },
  { href: '/profile', label: 'Profile', Icon: UserIcon, match: ['/profile'] },
];

// The sections on the Explore page, for the dropdown under "Explore".
const EXPLORE_SECTIONS = HOME_SECTIONS.map((s) => ({ href: `/home#${s.id}`, label: s.label }));

/** A floating bar that stays on screen while you scroll. Phones get a top logo bar and a bottom tab bar. */
export function TabBar() {
  const path = usePathname() ?? '/';
  const [exploreOpen, setExploreOpen] = useState(false);
  if (HIDE_ON.includes(path)) return null;
  const isOn = (m: string[]) => m.some((x) => path === x || path.startsWith(x));

  return (
    <>
      <header className="fixed inset-x-0 top-4 z-40 mx-auto hidden h-14 w-[min(1080px,calc(100%-2rem))] items-center justify-between rounded-full border border-line bg-white/90 px-6 shadow-[0_10px_30px_rgba(17,17,17,0.08)] backdrop-blur md:flex">
        <Link href="/home" className="font-display text-2xl font-extrabold tracking-[-0.03em] text-ink">
          glow check
        </Link>
        <nav aria-label="Main" className="flex items-center gap-7">
          {TABS.map((t) => {
            const on = isOn(t.match);
            if (t.href !== '/home') {
              return (
                <Link
                  key={t.href}
                  href={t.href}
                  aria-current={on ? 'page' : undefined}
                  className={`flex h-10 items-center gap-2 text-sm font-semibold ${on ? 'text-ink underline underline-offset-8 decoration-2' : 'text-muted hover:text-ink'}`}
                >
                  <t.Icon size={18} />
                  {t.label}
                </Link>
              );
            }
            return (
              <div key={t.href} className="relative" onMouseEnter={() => setExploreOpen(true)} onMouseLeave={() => setExploreOpen(false)}>
                <Link
                  href={t.href}
                  aria-current={on ? 'page' : undefined}
                  aria-expanded={exploreOpen}
                  onFocus={() => setExploreOpen(true)}
                  onBlur={() => setExploreOpen(false)}
                  className={`flex h-10 items-center gap-2 text-sm font-semibold ${on ? 'text-ink underline underline-offset-8 decoration-2' : 'text-muted hover:text-ink'}`}
                >
                  <t.Icon size={18} />
                  {t.label}
                </Link>
                {exploreOpen && (
                  <div className="absolute left-1/2 top-full z-50 w-72 -translate-x-1/2 pt-3">
                    <ul className="flex max-h-[70vh] flex-col overflow-y-auto rounded-2xl border border-line bg-white p-2 shadow-[0_18px_40px_rgba(17,17,17,0.12)]">
                      {EXPLORE_SECTIONS.map((s) => (
                        <li key={s.href}>
                          <Link href={s.href} className="block rounded-xl px-4 py-3 text-[15px] font-semibold text-ink hover:bg-soft">
                            {s.label}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            );
          })}
        </nav>
      </header>

      <header className="fixed inset-x-3 top-3 z-40 flex h-12 items-center justify-between rounded-full border border-line bg-white/90 px-5 shadow-[0_8px_24px_rgba(17,17,17,0.08)] backdrop-blur md:hidden">
        <Link href="/home" className="font-display text-xl font-extrabold tracking-[-0.03em] text-ink">
          glow check
        </Link>
      </header>

      <nav aria-label="Main" className="fixed inset-x-3 bottom-3 z-40 grid h-[68px] grid-cols-5 rounded-full border border-line bg-white/90 shadow-[0_8px_24px_rgba(17,17,17,0.10)] backdrop-blur md:hidden">
        {TABS.map((t) => (
          <Link
            key={t.href}
            href={t.href}
            aria-current={isOn(t.match) ? 'page' : undefined}
            className={`flex flex-col items-center justify-center gap-1 text-[11px] font-bold ${isOn(t.match) ? 'text-ink' : 'text-muted'}`}
          >
            <t.Icon />
            {t.label}
          </Link>
        ))}
      </nav>
    </>
  );
}
