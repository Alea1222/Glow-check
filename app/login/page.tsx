'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useProfile } from '@/components/ProfileProvider';
import { BackIcon } from '@/components/Icons';
import { getBrowserSupabase } from '@/lib/supabase/client';

export default function Login() {
  const supabase = getBrowserSupabase();
  const { profile, updateProfile, user } = useProfile();
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [status, setStatus] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');
  const [error, setError] = useState('');
  // Set after load (not during render) so server and browser HTML match.
  const [authNote, setAuthNote] = useState<string | null>(null);
  useEffect(() => {
    const reason = new URLSearchParams(window.location.search).get('auth');
    if (reason === 'failed')
      setAuthNote('We couldn’t finish signing you in. Open the link in the same browser you asked for it from, then try again.');
    else if (reason === 'missing-code') setAuthNote('That sign-in link is incomplete. Ask for a new one.');
  }, []);

  const next = () => router.push(profile.onboarded ? '/home' : '/onboarding');
  const redirectTo = typeof window !== 'undefined' ? `${window.location.origin}/auth/callback` : undefined;

  async function sendLink(e: React.FormEvent) {
    e.preventDefault();
    if (!supabase) return next();
    setStatus('sending');
    const { error } = await supabase.auth.signInWithOtp({ email, options: { emailRedirectTo: redirectTo } });
    if (error) {
      setError(error.message);
      setStatus('error');
    } else setStatus('sent');
  }

  async function google() {
    if (!supabase) return next();
    await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo } });
  }

  if (user) {
    return (
      <div className="mx-auto flex max-w-md flex-col gap-4 px-6 py-10">
        <h1 className="text-2xl font-extrabold">You’re signed in</h1>
        <p className="text-muted">{user.email}</p>
        <button type="button" className="btn-primary" onClick={next}>
          Continue
        </button>
      </div>
    );
  }

  return (
    <div className="mx-auto flex max-w-md flex-col gap-4 px-6 py-7">
      <Link href="/" aria-label="Back" className="-ml-3 flex h-11 w-11 items-center justify-center rounded-md">
        <BackIcon />
      </Link>
      <div className="flex flex-col gap-1.5">
        <h1 className="h1">Create your free account</h1>
        <p className="text-[15px] leading-relaxed text-muted">Save products, get price-drop alerts and keep your beauty profile.</p>
      </div>

      <form onSubmit={sendLink} className="flex flex-col gap-4">
        <label className="flex flex-col gap-1.5">
          <span className="text-[13px] font-bold">First name</span>
          <input
            type="text"
            value={profile.displayName}
            onChange={(e) => updateProfile({ displayName: e.target.value })}
            placeholder="Your name"
            className="h-[52px] rounded-md border border-[#D9CFDC] px-3.5 text-base"
          />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="text-[13px] font-bold">Email</span>
          <input
            type="email"
            required={Boolean(supabase)}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            className="h-[52px] rounded-md border border-[#D9CFDC] px-3.5 text-base"
          />
        </label>
        <button type="submit" className="btn-primary h-[54px]" disabled={status === 'sending'}>
          {supabase ? (status === 'sending' ? 'Sending…' : 'Email me a sign-in link') : 'Continue'}
        </button>
      </form>

      {authNote && (
        <p role="alert" className="rounded-md bg-warn-tint px-3 py-2.5 text-sm font-semibold text-warn">
          {authNote}
        </p>
      )}

      {status === 'sent' && (
        <p role="status" className="rounded-md bg-good-tint px-3 py-2.5 text-sm font-semibold text-good-dark">
          Check your email for a sign-in link. You can keep going in the meantime.
        </p>
      )}
      {status === 'error' && (
        <p role="alert" className="rounded-md bg-warn-tint px-3 py-2.5 text-sm font-semibold text-warn">
          {error}
        </p>
      )}

      <div className="flex items-center gap-2.5 text-xs text-muted">
        <span className="h-px flex-1 bg-line" />
        or
        <span className="h-px flex-1 bg-line" />
      </div>
      <button type="button" className="h-[50px] rounded-md border border-[#D9CFDC] text-[15px] font-bold" onClick={google}>
        Continue with Google
      </button>
      <button type="button" className="h-11 text-sm font-semibold text-muted underline" onClick={next}>
        Skip for now
      </button>
      {!supabase && <p className="text-center text-xs text-muted">Sign-in turns on once Supabase is connected (see README).</p>}
      <p className="text-center text-xs leading-relaxed text-muted">We never sell your data or share your profile with brands.</p>
    </div>
  );
}
