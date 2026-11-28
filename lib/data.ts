// Loads the product catalog — from Supabase when it's configured,
// otherwise from data/seed.json (demo mode).

import 'server-only';
import { cache } from 'react';
import { createClient } from '@supabase/supabase-js';
import seed from '@/data/seed.json';
import { SUPABASE_ANON_KEY, SUPABASE_URL, hasSupabase } from './supabase/config';
import { fromRow } from './fromRow';
import type { Product } from './types';

/* eslint-disable @typescript-eslint/no-explicit-any */

export const getAllProducts = cache(async (): Promise<Product[]> => {
  if (!hasSupabase) return (seed as any).products as Product[];
  const db = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: false } });
  const { data, error } = await db
    .from('products')
    .select('*, prices(*), reviews(*), expert_notes(*), videos(*)')
    .is('owner_id', null) // shared catalogue only: never a user's private products
    .order('name');
  if (error) {
    console.error('Supabase products error:', error.message);
    return (seed as any).products as Product[];
  }
  return (data ?? []).map(fromRow);
});

export async function getProduct(id: string): Promise<Product | null> {
  const all = await getAllProducts();
  return all.find((p) => p.id === id) ?? null;
}
