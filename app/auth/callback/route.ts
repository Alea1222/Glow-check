import { NextResponse } from 'next/server';
import { getServerSupabase } from '@/lib/supabase/server';
import { hasSupabase } from '@/lib/supabase/config';

// Supabase sends people here after they click the email link or sign in with Google.
export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get('code');
  if (hasSupabase && code) {
    const supabase = await getServerSupabase();
    await supabase.auth.exchangeCodeForSession(code);
  }
  return NextResponse.redirect(new URL('/onboarding', url.origin));
}
