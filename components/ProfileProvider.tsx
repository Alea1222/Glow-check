'use client';

// Holds the user's beauty profile, saved products and compare picks.
// - Not logged in (or demo mode): kept in this browser (localStorage).
// - Logged in with Supabase: loaded from and saved to the `profiles` and
//   `saved_products` tables. Anything filled in before logging in is kept.

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import { DEFAULT_PROFILE } from '@/lib/constants';
import { getBrowserSupabase } from '@/lib/supabase/client';
import type { Profile } from '@/lib/types';
import { sanitizeShelf, type Routine, type Shelf, type ShelfEntry } from '@/lib/shelf';
import { dayKey, sanitizeLog, toggleCheck, type RoutineLog } from '@/lib/routine';
import { isCustomProduct, sanitizeCustomList } from '@/lib/custom';
import type { Product } from '@/lib/types';

type Ctx = {
  ready: boolean;
  user: User | null;
  profile: Profile;
  updateProfile: (patch: Partial<Profile>) => void;
  saved: string[];
  toggleSaved: (id: string) => void;
  shelf: Shelf;
  setShelfEntry: (id: string, entry: ShelfEntry) => void;
  /** Products the user added themselves. Kept in this browser; never shown in Explore. */
  custom: Product[];
  addCustom: (p: Product) => void;
  updateCustom: (p: Product) => void;
  /** Deletes a user-added product, and takes it off the shelf and routines. */
  removeCustom: (id: string) => void;
  routineLog: RoutineLog;
  /** Checks a product off (or back on) in today's routine. routineIds: every product in that routine. */
  toggleRoutineCheck: (routine: Routine, productId: string, routineIds: string[]) => void;
  compare: string[];
  toggleCompare: (id: string) => void;
  clearCompare: () => void;
  signOut: () => Promise<void>;
  resetAll: () => void;
};

const ProfileContext = createContext<Ctx | null>(null);
const LS_KEY = 'glowcheck:v1';

// Shelf details and routine check-offs are kept in this browser only for now (not synced to Supabase yet).
type Local = { profile: Profile; saved: string[]; compare: string[]; shelf: Shelf; routineLog: RoutineLog; custom: Product[] };

function readLocal(): Local {
  try {
    const raw = window.localStorage.getItem(LS_KEY);
    if (raw) {
      const v = JSON.parse(raw);
      const custom = sanitizeCustomList(v.custom);
      const saved: string[] = v.saved ?? [];
      return {
        profile: { ...DEFAULT_PROFILE, ...v.profile },
        saved,
        compare: v.compare ?? [],
        shelf: sanitizeShelf(v.shelf, saved),
        routineLog: sanitizeLog(v.routineLog, dayKey(new Date())),
        custom,
      };
    }
  } catch {
    /* storage blocked — fall through */
  }
  return { profile: DEFAULT_PROFILE, saved: [], compare: [], shelf: {}, routineLog: {}, custom: [] };
}

function writeLocal(v: Local) {
  try {
    window.localStorage.setItem(LS_KEY, JSON.stringify(v));
  } catch {
    /* ignore */
  }
}

const toRow = (id: string, p: Profile) => ({
  id,
  display_name: p.displayName,
  skin: p.skin,
  midday: p.midday,
  shade: p.shade,
  undertone: p.undertone,
  scents: p.scents,
  avoid: p.avoid,
  budget: p.budget,
  hide_sponsored: p.hideSponsored,
  onboarded: p.onboarded,
  updated_at: new Date().toISOString(),
});

/* eslint-disable @typescript-eslint/no-explicit-any */
const fromRow = (r: any): Profile => ({
  displayName: r.display_name ?? '',
  skin: r.skin,
  midday: r.midday,
  shade: r.shade,
  undertone: r.undertone,
  scents: r.scents ?? [],
  avoid: r.avoid ?? [],
  budget: r.budget,
  hideSponsored: r.hide_sponsored,
  onboarded: r.onboarded,
});

export function ProfileProvider({ children }: { children: React.ReactNode }) {
  const supabase = getBrowserSupabase();
  const [ready, setReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile>(DEFAULT_PROFILE);
  const [saved, setSaved] = useState<string[]>([]);
  const [compare, setCompare] = useState<string[]>([]);
  const [shelf, setShelf] = useState<Shelf>({});
  const [routineLog, setRoutineLog] = useState<RoutineLog>({});
  const [custom, setCustom] = useState<Product[]>([]);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // 1. load from this browser
  useEffect(() => {
    const l = readLocal();
    setProfile(l.profile);
    setSaved(l.saved);
    setCompare(l.compare);
    setShelf(l.shelf);
    setRoutineLog(l.routineLog);
    setCustom(l.custom);
    setReady(true);
  }, []);

  // 2. keep the browser copy up to date
  useEffect(() => {
    if (ready) writeLocal({ profile, saved, compare, shelf, routineLog, custom });
  }, [ready, profile, saved, compare, shelf, routineLog, custom]);

  // 3. when logged in, sync with Supabase
  const loadRemote = useCallback(
    async (u: User) => {
      if (!supabase) return;
      const local = readLocal();
      const { data: row } = await supabase.from('profiles').select('*').eq('id', u.id).maybeSingle();
      if (row) {
        // Keep the optional answers stored in this browser: the database doesn't have them yet.
        setProfile({ ...local.profile, ...fromRow(row) });
      } else {
        // first login: keep what they filled in before signing up
        await supabase.from('profiles').upsert(toRow(u.id, local.profile));
      }
      const { data: savedRows } = await supabase.from('saved_products').select('product_id').eq('user_id', u.id);
      const remote = (savedRows ?? []).map((r: any) => r.product_id as string);
      const merged = Array.from(new Set([...remote, ...local.saved]));
      // User-added products stay in this browser for now: the database has no row for them.
      const missing = merged.filter((id) => !remote.includes(id) && !id.startsWith('custom:'));
      if (missing.length) await supabase.from('saved_products').upsert(missing.map((product_id) => ({ user_id: u.id, product_id })));
      setSaved(merged);
      setShelf((prev) => sanitizeShelf(prev, merged));
    },
    [supabase],
  );

  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getUser().then(({ data }) => {
      setUser(data.user);
      if (data.user) loadRemote(data.user);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_e, session) => {
      const u = session?.user ?? null;
      setUser(u);
      if (u) loadRemote(u);
    });
    return () => sub.subscription.unsubscribe();
  }, [supabase, loadRemote]);

  const updateProfile = useCallback(
    (patch: Partial<Profile>) => {
      setProfile((prev) => {
        const next = { ...prev, ...patch };
        if (supabase && user) {
          if (saveTimer.current) clearTimeout(saveTimer.current);
          saveTimer.current = setTimeout(() => {
            supabase.from('profiles').upsert(toRow(user.id, next));
          }, 400);
        }
        return next;
      });
    },
    [supabase, user],
  );

  const toggleSaved = useCallback(
    (id: string) => {
      setSaved((prev) => {
        const has = prev.includes(id);
        // User-added products have no database row yet, so they are only saved in this browser.
        if (supabase && user && !id.startsWith('custom:')) {
          if (has) supabase.from('saved_products').delete().eq('user_id', user.id).eq('product_id', id).then();
          else supabase.from('saved_products').upsert({ user_id: user.id, product_id: id }).then();
        }
        return has ? prev.filter((x) => x !== id) : [...prev, id];
      });
      // Removing a product from the shelf also clears its status and routine.
      setShelf((prev) => {
        if (!(id in prev) || !saved.includes(id)) return prev;
        const { [id]: _removed, ...rest } = prev;
        return rest;
      });
    },
    [supabase, user, saved],
  );

  const setShelfEntry = useCallback((id: string, entry: ShelfEntry) => {
    setShelf((prev) => ({ ...prev, [id]: entry }));
  }, []);

  const addCustom = useCallback((p: Product) => {
    if (!isCustomProduct(p)) return;
    setCustom((prev) => (prev.some((x) => x.id === p.id) ? prev : [...prev, p]));
  }, []);

  const updateCustom = useCallback((p: Product) => {
    if (!isCustomProduct(p)) return;
    setCustom((prev) => prev.map((x) => (x.id === p.id ? p : x)));
  }, []);

  const removeCustom = useCallback((id: string) => {
    if (!id.startsWith('custom:')) return;
    setCustom((prev) => prev.filter((x) => x.id !== id));
    setSaved((prev) => prev.filter((x) => x !== id));
    setShelf((prev) => {
      const { [id]: _removed, ...rest } = prev;
      return rest;
    });
  }, []);

  const toggleRoutineCheck = useCallback((routine: Routine, productId: string, routineIds: string[]) => {
    setRoutineLog((prev) => toggleCheck(prev, dayKey(new Date()), routine, productId, routineIds));
  }, []);

  const toggleCompare = useCallback((id: string) => {
    setCompare((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : prev.length >= 3 ? prev : [...prev, id]));
  }, []);

  const value = useMemo<Ctx>(
    () => ({
      ready,
      user,
      profile,
      updateProfile,
      saved,
      toggleSaved,
      shelf,
      setShelfEntry,
      custom,
      addCustom,
      updateCustom,
      removeCustom,
      routineLog,
      toggleRoutineCheck,
      compare,
      toggleCompare,
      clearCompare: () => setCompare([]),
      signOut: async () => {
        await supabase?.auth.signOut();
        setUser(null);
      },
      resetAll: () => {
        setProfile(DEFAULT_PROFILE);
        setSaved([]);
        setCompare([]);
        setShelf({});
        setRoutineLog({});
        setCustom([]);
      },
    }),
    [ready, user, profile, updateProfile, saved, toggleSaved, shelf, setShelfEntry, custom, addCustom, updateCustom, removeCustom, routineLog, toggleRoutineCheck, compare, toggleCompare, supabase],
  );

  return <ProfileContext.Provider value={value}>{children}</ProfileContext.Provider>;
}

export function useProfile() {
  const ctx = useContext(ProfileContext);
  if (!ctx) throw new Error('useProfile must be used inside <ProfileProvider>');
  return ctx;
}
