'use client';

import Link from 'next/link';
import { useProfile } from '@/components/ProfileProvider';
import { CheckIcon } from '@/components/Icons';
import { SHADES, slugify } from '@/lib/constants';

export default function Done() {
  const { profile } = useProfile();
  const name = profile.displayName.trim();
  const chips = [
    `${profile.skin} skin`,
    `Midday: ${profile.midday.toLowerCase()}`,
    `${SHADES[profile.shade].label} · ${profile.undertone}`,
    `Avoids: ${profile.avoid.length ? profile.avoid.join(', ') : 'nothing'}`,
    profile.budget,
  ];

  return (
    <div className="mx-auto flex min-h-[calc(100vh-30px)] max-w-md flex-col items-center gap-4 px-6 pb-6 pt-16 text-center">
      <span className="flex h-[76px] w-[76px] items-center justify-center rounded-full bg-good-tint text-good">
        <CheckIcon size={36} />
      </span>
      <h1 className="text-[26px] font-extrabold tracking-tight">You’re all set{name ? `, ${name}` : ''}</h1>
      <p className="text-[15px] leading-relaxed text-muted">Your profile is saved. Every product you look at will show how well it matches you.</p>
      <div className="flex flex-wrap justify-center gap-2">
        {chips.map((c) => (
          <span key={c} className="rounded-full bg-soft px-3 py-2 text-[13px] font-bold">
            {c}
          </span>
        ))}
      </div>
      <div className="flex-1" />
      <div className="flex w-full flex-col gap-2.5 text-left">
        <span className="text-[17px] font-extrabold">What are you shopping for today?</span>
        <div className="grid grid-cols-3 gap-2">
          {['Moisturizer', 'Concealer', 'Sunscreen'].map((c) => (
            <Link key={c} href={`/c/${slugify(c)}`} className="flex h-[52px] items-center justify-center rounded-md border-2 border-line text-sm font-bold">
              {c}
            </Link>
          ))}
        </div>
      </div>
      <Link href="/home" className="btn-primary h-[54px] w-full">
        Just browsing
      </Link>
    </div>
  );
}
