'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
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

/** Computers get a floating bar that stays on screen. Phones get a top logo bar and a bottom tab bar, edge to edge, that tuck away while scrolling down. */
export function TabBar() {
  const path = usePathname() ?? '/';
  const [exploreOpen, setExploreOpen] = useState(false);
  const hiddenHere = HIDE_ON.includes(path);
  // Phones: both bars slide away while you scroll down and come back when you scroll up.
  const [tucked, setTucked] = useState(false);
  useEffect(() => {
    setTucked(false);
    if (hiddenHere) return;
    let last = window.scrollY;
    const onScroll = () => {
      const y = window.scrollY;
      if (y < 64) setTucked(false);
      else if (y > last + 8) setTucked(true);
      else if (y < last - 8) setTucked(false);
      else return;
      last = y;
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [path, hiddenHere]);
  // Sticky rows (section menus, the compare bar, the chat button) read these to sit next to the bars.
  useEffect(() => {
    const root = document.documentElement.style;
    const show = !hiddenHere && !tucked;
    root.setProperty('--top-bar', show ? '3.5rem' : '0px');
    root.setProperty('--bottom-bar', hiddenHere ? '0px' : tucked ? 'env(safe-area-inset-bottom)' : 'calc(4rem + env(safe-area-inset-bottom))');
  }, [hiddenHere, tucked]);
  if (hiddenHere) return null;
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

      <header
        className={`fixed inset-x-0 top-0 z-40 flex h-14 items-center border-b border-line bg-white/95 px-5 backdrop-blur transition-transform duration-300 md:hidden ${tucked ? '-translate-y-full' : ''}`}
      >
        <Link href="/home" className="font-display text-xl font-extrabold tracking-[-0.03em] text-ink">
          glow check
        </Link>
      </header>

      <nav
        aria-label="Main"
        className={`fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-line bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur transition-transform duration-300 md:hidden ${tucked ? 'translate-y-full' : ''}`}
      >
        {TABS.map((t) => (
          <Link
            key={t.href}
            href={t.href}
            aria-current={isOn(t.match) ? 'page' : undefined}
            className={`flex h-16 flex-col items-center justify-center gap-1 text-[11px] font-bold ${isOn(t.match) ? 'text-ink' : 'text-muted'}`}
          >
            <t.Icon />
            {t.label}
          </Link>
        ))}
      </nav>
    </>
  );
}
