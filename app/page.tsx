'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useProfile } from '@/components/ProfileProvider';
import { ShieldIcon } from '@/components/Icons';

const SLIDES = [
  { title: 'Every review in one place', text: 'We pull reviews from stores, Reddit, TikTok and YouTube so you don’t have to search all over the internet.', tint: '#FBE9F0' },
  { title: 'No ads. No paid rankings.', text: 'We remove sponsored and free-product reviews, and brands can’t pay to rank higher.', tint: '#E8F4EC' },
  { title: 'Made for your skin', text: 'Tell us your skin type, shade and must-avoids. Every product shows how well it matches you.', tint: '#E3DDF3' },
];

export default function Welcome() {
  const { ready, profile } = useProfile();
  const router = useRouter();
  const [i, setI] = useState(0);

  useEffect(() => {
    if (ready && profile.onboarded) router.replace('/home');
  }, [ready, profile.onboarded, router]);

  const s = SLIDES[i];
  return (
    <div className="mx-auto flex min-h-[calc(100vh-30px)] max-w-md flex-col gap-5 px-6 py-7">
      <div className="flex items-center justify-between">
        <span className="text-lg font-extrabold">Glow Check</span>
        <Link href="/login" className="px-3 py-2 text-sm font-semibold text-muted">
          Skip
        </Link>
      </div>
      <div className="flex min-h-[280px] flex-1 items-center justify-center rounded-md" style={{ background: s.tint }}>
        <ShieldIcon size={110} className="text-brand-dark" />
      </div>
      <div className="flex flex-col gap-2">
        <h1 className="h1">{s.title}</h1>
        <p className="text-[15px] leading-relaxed text-muted">{s.text}</p>
      </div>
      <div className="flex gap-1.5" aria-hidden>
        {SLIDES.map((_, k) => (
          <span key={k} className={`h-2 rounded-full ${k === i ? 'w-6 bg-brand' : 'w-2 bg-[#E2DAE5]'}`} />
        ))}
      </div>
      {i < SLIDES.length - 1 ? (
        <button type="button" className="btn-primary h-[54px]" onClick={() => setI(i + 1)}>
          Next
        </button>
      ) : (
        <Link href="/login" className="btn-primary h-[54px]">
          Get started
        </Link>
      )}
    </div>
  );
}
