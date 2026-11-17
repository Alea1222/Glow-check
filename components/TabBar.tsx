'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { SearchIcon, ShelfIcon, SunMoonIcon, UserIcon } from './Icons';

const HIDE_ON = ['/', '/login', '/onboarding', '/onboarding/done'];

const TABS = [
  { href: '/home', label: 'Explore', Icon: SearchIcon, match: ['/home', '/c/', '/p/', '/compare', '/how-we-score'] },
  { href: '/saved', label: 'Shelf', Icon: ShelfIcon, match: ['/saved'] },
  { href: '/routine', label: 'Routine', Icon: SunMoonIcon, match: ['/routine'] },
  { href: '/profile', label: 'Profile', Icon: UserIcon, match: ['/profile'] },
];

/** Bottom tab bar on phones, top bar on bigger screens. */
export function TabBar() {
  const path = usePathname() ?? '/';
  if (HIDE_ON.includes(path)) return null;
  const isOn = (m: string[]) => m.some((x) => path === x || path.startsWith(x));

  return (
    <>
      <header className="sticky top-0 z-30 hidden border-b border-line bg-white/95 backdrop-blur md:block">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-6">
          <Link href="/home" className="font-display text-2xl font-extrabold tracking-[-0.03em] text-ink">
            glow check
          </Link>
          <nav aria-label="Main" className="flex gap-8">
            {TABS.map((t) => (
              <Link
                key={t.href}
                href={t.href}
                aria-current={isOn(t.match) ? 'page' : undefined}
                className={`flex h-10 items-center gap-2 border-b-2 text-sm font-semibold ${isOn(t.match) ? 'border-ink text-ink' : 'border-transparent text-muted hover:text-ink'}`}
              >
                <t.Icon size={18} />
                {t.label}
              </Link>
            ))}
          </nav>
        </div>
      </header>
      <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-30 grid h-[72px] grid-cols-4 border-t border-line bg-white pb-2 md:hidden">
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
