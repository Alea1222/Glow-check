export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';
export const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '';

/** True when Supabase keys are set. Otherwise the app runs in demo mode. */
export const hasSupabase = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);
