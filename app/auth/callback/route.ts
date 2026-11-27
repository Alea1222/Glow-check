import { NextResponse } from 'next/server';
import { getServerSupabase } from '@/lib/supabase/server';
import { hasSupabase } from '@/lib/supabase/config';

// Supabase sends people here after they click the email link or sign in with Google.
// If the sign-in can't be completed, say so on the login page instead of silently moving on.
export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get('code');
  if (!hasSupabase) return NextResponse.redirect(new URL('/onboarding', url.origin));

  if (!code) return NextResponse.redirect(new URL('/login?auth=missing-code', url.origin));

  const supabase = await getServerSupabase();
  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) {
    // The usual cause: the link was opened in a different browser from the one that asked for it.
    console.warn('[auth/callback] could not finish sign-in:', error.message);
    return NextResponse.redirect(new URL('/login?auth=failed', url.origin));
  }
  return NextResponse.redirect(new URL('/onboarding', url.origin));
}
