'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useProfile } from '@/components/ProfileProvider';
import { ChevronIcon } from '@/components/Icons';
import { QUIZ, SHADES } from '@/lib/constants';
import { hasSupabase } from '@/lib/supabase/config';

export default function ProfilePage() {
  const router = useRouter();
  const { profile, updateProfile, user, signOut, resetAll, sync, discardUnsaved } = useProfile();
  const [unsaved, setUnsaved] = useState<number | null>(null);
  const list = (a: string[]) => (a.length ? a.join(', ') : 'None');
  const stepOf = (key: string) => QUIZ.findIndex((q) => q.key === key);

  const rows = [
    { label: 'Skin type', value: profile.skin, key: 'skin' },
    { label: 'Midday feel', value: profile.midday, key: 'midday' },
    { label: 'Shade', value: `${SHADES[profile.shade].label} · ${profile.undertone}`, key: 'shade', hex: SHADES[profile.shade].hex },
    { label: 'Scents', value: list(profile.scents), key: 'scents' },
    { label: 'Avoid', value: list(profile.avoid), key: 'avoid' },
    { label: 'Budget', value: profile.budget, key: 'budget' },
    { label: 'Concerns', value: profile.concerns?.length ? profile.concerns.join(', ') : 'Not set', key: 'concerns' },
    { label: 'Climate', value: profile.climate || 'Not set', key: 'climate' },
    { label: 'Finish', value: profile.finishes?.length ? profile.finishes.join(', ') : 'Not set', key: 'finishes' },
  ];
  const name = profile.displayName.trim();

  return (
    <div className="mx-auto flex max-w-xl flex-col gap-4 px-5 py-6">
      <div className="flex items-center gap-3.5">
        <span className="flex h-[58px] w-[58px] shrink-0 items-center justify-center rounded-full bg-brand-tint text-[22px] font-extrabold text-brand-dark">
          {(name[0] ?? '?').toUpperCase()}
        </span>
        <div className="flex flex-1 flex-col">
          <label className="sr-only" htmlFor="name">
            Your name
          </label>
          <input
            id="name"
            value={profile.displayName}
            onChange={(e) => updateProfile({ displayName: e.target.value })}
            placeholder="Add your name"
            className="text-[22px] font-extrabold outline-none placeholder:text-muted"
          />
          <span className="text-xs text-muted">{user ? `Signed in as ${user.email}` : 'Private beauty profile · not signed in'}</span>
        </div>
      </div>

      {!profile.onboarded && (
        <Link href="/onboarding" className="rounded-md bg-brand-tint p-4 text-sm font-bold text-brand-dark">
          Take the 1-minute quiz to get personal matches →
        </Link>
      )}

      <div className="overflow-hidden rounded-md border border-line">
        {rows.map((r) => (
          <Link key={r.key} href={`/onboarding?step=${stepOf(r.key)}&edit=1`} className="flex min-h-14 items-center gap-3 border-b border-[#F0EBF1] px-3.5 py-2.5 last:border-b-0">
            <span className="w-24 shrink-0 text-[13px] font-semibold text-muted">{r.label}</span>
            {r.hex && <span className="h-[18px] w-[18px] shrink-0 rounded-[5px]" style={{ background: r.hex }} />}
            <span className="min-w-0 flex-1 text-sm font-bold leading-snug">{r.value}</span>
            <ChevronIcon className="shrink-0 text-[#9A8F9E]" />
          </Link>
        ))}
      </div>

      <button
        type="button"
        aria-pressed={profile.hideSponsored}
        onClick={() => updateProfile({ hideSponsored: !profile.hideSponsored })}
        className="flex items-center justify-between gap-3 rounded-md border border-line p-3.5 text-left"
      >
        <span className="flex flex-col">
          <span className="text-sm font-bold">Hide sponsored reviews</span>
          <span className="text-xs text-muted">Changes ratings on every product page</span>
        </span>
        <span className={`flex h-7 w-[46px] shrink-0 items-center rounded-full p-[3px] ${profile.hideSponsored ? 'justify-end bg-good' : 'justify-start bg-[#CFC6D2]'}`}>
          <span className="h-[22px] w-[22px] rounded-full bg-white" />
        </span>
      </button>

      <Link href="/community/me" className="flex items-center justify-between rounded-md border border-line p-3.5 text-sm font-bold">
        <span>
          Your Community page
          <span className="mt-0.5 block text-[12px] font-semibold text-muted">Demo: rankings and profile, saved in this browser</span>
        </span>
        <ChevronIcon className="text-[#9A8F9E]" />
      </Link>

      <Link href="/how-we-score" className="flex items-center justify-between rounded-md border border-line p-3.5 text-sm font-bold">
        How we score products
        <ChevronIcon className="text-[#9A8F9E]" />
      </Link>

      <Link href="/onboarding" className="btn-secondary">
        Retake the full quiz
      </Link>

      {hasSupabase &&
        (user ? (
          <div className="flex flex-col gap-3">
            <button
              type="button"
              className="btn-secondary self-start"
              onClick={async () => {
                const r = await signOut();
                setUnsaved(r.ok ? null : r.unsaved);
              }}
            >
              Sign out
            </button>
            {unsaved !== null && (
              <div role="alert" className="flex flex-col gap-2 rounded-md bg-warn-tint p-4 text-sm">
                <p>
                  {unsaved} {unsaved === 1 ? 'change is' : 'changes are'} not saved yet. Sign out after {sync.phase === 'offline' ? 'you’re back online' : 'they’re saved'}, or discard them.
                </p>
                <button
                  type="button"
                  className="self-start font-semibold text-warn underline underline-offset-4"
                  onClick={async () => {
                    discardUnsaved();
                    const r = await signOut({ discard: true });
                    setUnsaved(r.ok ? null : r.unsaved);
                  }}
                >
                  Discard them and sign out
                </button>
              </div>
            )}
          </div>
        ) : (
          <Link href="/login" className="btn-primary">
            Sign in to save your profile
          </Link>
        ))}

      <button
        type="button"
        className="h-10 text-[13px] font-semibold text-muted underline"
        onClick={() => {
          resetAll();
          router.push('/');
        }}
      >
        Reset demo and start from the welcome screen
      </button>
    </div>
  );
}
