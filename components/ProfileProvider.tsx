'use client';

// Holds the user's beauty profile, saved products and compare picks.
// - Not logged in (or demo mode): kept in this browser (localStorage).
// - Logged in with Supabase: loaded from and saved to the `profiles`, `saved_products`
//   and `products` (your own products) tables. Anything filled in before logging in is kept.
//   Shelf changes are queued and sent safely (see lib/shelfSync.ts and lib/shelfController.ts).

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import { DEFAULT_PROFILE } from '@/lib/constants';
import { getBrowserSupabase } from '@/lib/supabase/client';
import type { Profile } from '@/lib/types';
import { DEFAULT_ENTRY, sanitizeShelf, type Routine, type Shelf, type ShelfEntry } from '@/lib/shelf';
import { dayKey, sanitizeLog, toggleCheck, type RoutineLog } from '@/lib/routine';
import { isCustomProduct, sanitizeCustomList } from '@/lib/custom';
import type { Product } from '@/lib/types';
import { emptySync, planFirstSync, type Conflict, type SyncState } from '@/lib/shelfSync';
import { ShelfSyncController, type SyncView } from '@/lib/shelfController';
import { loadRemoteShelf, makeSupabaseStore } from '@/lib/shelfStore';

const IDLE: SyncView = { phase: 'idle', pending: 0, conflicts: [], rejected: [] };

type SignOutResult = { ok: true } | { ok: false; unsaved: number };

type Ctx = {
  ready: boolean;
  user: User | null;
  profile: Profile;
  updateProfile: (patch: Partial<Profile>) => void;
  saved: string[];
  toggleSaved: (id: string) => void;
  shelf: Shelf;
  setShelfEntry: (id: string, entry: ShelfEntry) => void;
  /** Products the user added themselves. Never shown in Explore. */
  custom: Product[];
  addCustom: (p: Product) => void;
  updateCustom: (p: Product) => void;
  /** Deletes a user-added product, and takes it off the shelf and routines. */
  removeCustom: (id: string) => void;
  /** Save status for the Shelf: pending changes, conflicts and refusals. */
  sync: SyncView;
  /** The user picked which version of a conflicted product to keep. */
  resolveConflict: (productId: string, choice: 'mine' | 'theirs') => void;
  /** Drop a change the database refused. */
  discardRejected: (opId: string) => void;
  /** Throw away changes that haven't been saved yet (the user chose to). */
  discardUnsaved: () => void;
  routineLog: RoutineLog;
  /** Checks a product off (or back on) in today's routine. routineIds: every product in that routine. */
  toggleRoutineCheck: (routine: Routine, productId: string, routineIds: string[]) => void;
  compare: string[];
  toggleCompare: (id: string) => void;
  clearCompare: () => void;
  /** Signs out only when nothing is unsaved. Otherwise returns how many changes are waiting. */
  signOut: (options?: { discard?: boolean }) => Promise<SignOutResult>;
  resetAll: () => void;
};

const ProfileContext = createContext<Ctx | null>(null);
const LS_KEY = 'glowcheck:v1';
const syncKey = (uid: string) => `glowcheck:sync:${uid}`;
const backupKey = (uid: string) => `glowcheck:backup:${uid}`;

// Shelf details and routine check-offs are kept in this browser (routine checks are not synced yet: Stage 2b).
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

function readSync(uid: string): SyncState | null {
  try {
    const raw = window.localStorage.getItem(syncKey(uid));
    if (!raw) return null;
    const v = JSON.parse(raw) as Partial<SyncState>;
    return { queue: Array.isArray(v.queue) ? v.queue : [], versions: v.versions ?? {}, productBase: v.productBase ?? {} };
  } catch {
    return null;
  }
}

function writeSync(uid: string, s: SyncState) {
  try {
    window.localStorage.setItem(syncKey(uid), JSON.stringify(s));
  } catch {
    /* ignore: the queue then lives in memory until the next save */
  }
}

/** Removes this account's private data from the browser (sync queue, backup, and the shared store). */
function clearAccountKeys(uid: string | null) {
  try {
    if (uid) {
      window.localStorage.removeItem(syncKey(uid));
      window.localStorage.removeItem(backupKey(uid));
    }
    window.localStorage.removeItem(LS_KEY);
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
  const [sync, setSync] = useState<SyncView>(IDLE);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const controllerRef = useRef<ShelfSyncController | null>(null);
  const uidRef = useRef<string | null>(null);
  // The latest shelf, for handlers that run outside React's render.
  const shelfRef = useRef<Shelf>({});
  shelfRef.current = shelf;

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

  // Local changes made on the Shelf, applied from the database (a version won a conflict, or a removal was accepted).
  const adoptRemote = useCallback((productId: string, entry: ShelfEntry | null) => {
    if (entry === null) {
      setSaved((prev) => prev.filter((x) => x !== productId));
      setShelf((prev) => {
        const { [productId]: _gone, ...rest } = prev;
        return rest;
      });
      setCustom((prev) => prev.filter((p) => p.id !== productId));
      return;
    }
    setSaved((prev) => (prev.includes(productId) ? prev : [...prev, productId]));
    setShelf((prev) => ({ ...prev, [productId]: entry }));
  }, []);

  /** A user-added product was merged into an existing one: use the existing ID everywhere on this device. */
  const remapId = useCallback((from: string, to: string) => {
    setSaved((prev) => Array.from(new Set(prev.map((x) => (x === from ? to : x)))));
    setShelf((prev) => {
      if (!(from in prev)) return prev;
      const { [from]: moved, ...rest } = prev;
      return { ...rest, [to]: moved };
    });
    setCustom((prev) => {
      const seen = new Set<string>();
      const out: Product[] = [];
      for (const p of prev) {
        const next = p.id === from ? { ...p, id: to } : p;
        if (seen.has(next.id)) continue;
        seen.add(next.id);
        out.push(next);
      }
      return out;
    });
  }, []);

  /** A controller for this user, created once per sign-in. */
  const controllerFor = useCallback(
    (uid: string, initial: SyncState) => {
      if (!supabase) return null;
      const c = new ShelfSyncController({
        store: makeSupabaseStore(supabase, uid),
        initial,
        save: (s) => writeSync(uid, s),
        adopt: adoptRemote,
        remap: remapId,
        report: (v) => setSync(v),
      });
      controllerRef.current = c;
      return c;
    },
    [supabase, adoptRemote],
  );

  // 3. when logged in, sync with Supabase
  const loadRemote = useCallback(
    async (u: User) => {
      if (!supabase) return;
      // Already loaded for this user (the auth listener can fire twice): just send anything waiting.
      if (uidRef.current === u.id && controllerRef.current) {
        await controllerRef.current.flush();
        return;
      }
      uidRef.current = u.id;
      // Create the sync queue before anything else, so a change made while loading is kept and sent.
      const controller = controllerFor(u.id, readSync(u.id) ?? emptySync());
      if (!controller) return;
      const local = readLocal();

      // Profile: unchanged from before Stage 2.
      const { data: row } = await supabase.from('profiles').select('*').eq('id', u.id).maybeSingle();
      if (row) {
        // Keep the optional answers stored in this browser: the database doesn't have them yet.
        setProfile({ ...local.profile, ...fromRow(row) });
      } else {
        // first login: keep what they filled in before signing up
        const { error: upsertError } = await supabase.from('profiles').upsert(toRow(u.id, local.profile));
        if (upsertError) console.warn('[profile] could not create the profile row:', upsertError.message);
      }

      // Shelf: send what's waiting from last time first, then compare this browser with the database.
      if (controller.pending() > 0) {
        await controller.flush();
        if (controller.pending() > 0) return; // still waiting (offline, or a conflict to resolve)
      }

      let remote;
      try {
        remote = await loadRemoteShelf(supabase, u.id);
      } catch {
        setSync({ ...IDLE, phase: 'offline' });
        return; // keep the browser copy as it is
      }

      // Keep a copy of this browser's data before the first comparison, so nothing is lost if the merge goes wrong.
      try {
        window.localStorage.setItem(backupKey(u.id), JSON.stringify({ saved: local.saved, shelf: local.shelf, custom: local.custom, at: new Date().toISOString() }));
      } catch {
        /* ignore */
      }

      const plan = planFirstSync({ saved: local.saved, shelf: local.shelf, custom: local.custom }, remote.rows, remote.products, controller.snapshot().versions);
      // Shelf entries and product details that exist only in the database come down to this browser.
      setSaved((prev) => Array.from(new Set([...prev, ...plan.pullShelf.map((x) => x.productId)])));
      setShelf((prev) => {
        const next = { ...prev };
        for (const x of plan.pullShelf) next[x.productId] = x.entry;
        return next;
      });
      if (plan.pullProducts.length > 0) {
        setCustom((prev) => [...prev, ...plan.pullProducts.filter((p) => !prev.some((x) => x.id === p.id))]);
      }

      controller.seed(plan.state);
      controller.addConflicts(plan.conflicts as Conflict[]);
      await controller.flush();
      if (controller.pending() === 0 && plan.conflicts.length === 0) {
        try {
          window.localStorage.removeItem(backupKey(u.id));
        } catch {
          /* ignore */
        }
      }
    },
    [supabase, controllerFor],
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

  // When the connection comes back, send anything that was waiting.
  useEffect(() => {
    const again = () => controllerRef.current?.flush();
    window.addEventListener('online', again);
    return () => window.removeEventListener('online', again);
  }, []);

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
      const has = saved.includes(id);
      const c = controllerRef.current;
      if (c && user) {
        if (has) c.enqueueRemove(id);
        else c.enqueueShelf(id, shelfRef.current[id] ?? DEFAULT_ENTRY);
      }
      setSaved((prev) => (has ? prev.filter((x) => x !== id) : [...prev, id]));
      // Removing a product from the shelf also clears its status and routine.
      setShelf((prev) => {
        if (!(id in prev) || !saved.includes(id)) return prev;
        const { [id]: _removed, ...rest } = prev;
        return rest;
      });
    },
    [user, saved],
  );

  const setShelfEntry = useCallback(
    (id: string, entry: ShelfEntry) => {
      controllerRef.current?.enqueueShelf(id, entry);
      setShelf((prev) => ({ ...prev, [id]: entry }));
    },
    [],
  );

  const addCustom = useCallback((p: Product) => {
    if (!isCustomProduct(p)) return;
    controllerRef.current?.enqueueAdd(p);
    setCustom((prev) => (prev.some((x) => x.id === p.id) ? prev : [...prev, p]));
  }, []);

  const updateCustom = useCallback((p: Product) => {
    if (!isCustomProduct(p)) return;
    controllerRef.current?.enqueueProductEdit(p);
    setCustom((prev) => prev.map((x) => (x.id === p.id ? p : x)));
  }, []);

  const removeCustom = useCallback((id: string) => {
    if (!id.startsWith('custom:')) return;
    controllerRef.current?.enqueueDeleteProduct(id);
    setCustom((prev) => prev.filter((x) => x.id !== id));
    setSaved((prev) => prev.filter((x) => x !== id));
    setShelf((prev) => {
      const { [id]: _removed, ...rest } = prev;
      return rest;
    });
  }, []);

  const resolveConflict = useCallback((productId: string, choice: 'mine' | 'theirs') => {
    const c = controllerRef.current;
    if (!c) return;
    c.resolve(productId, choice, shelfRef.current[productId] ?? null);
    void c.flush();
  }, []);

  const discardRejected = useCallback((opId: string) => {
    controllerRef.current?.discardRejected(opId);
    void controllerRef.current?.flush();
  }, []);

  const discardUnsaved = useCallback(() => {
    controllerRef.current?.discardAll();
  }, []);

  const toggleRoutineCheck = useCallback((routine: Routine, productId: string, routineIds: string[]) => {
    setRoutineLog((prev) => toggleCheck(prev, dayKey(new Date()), routine, productId, routineIds));
  }, []);

  const toggleCompare = useCallback((id: string) => {
    setCompare((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : prev.length >= 3 ? prev : [...prev, id]));
  }, []);

  const clearPrivateState = useCallback(() => {
    setProfile(DEFAULT_PROFILE);
    setSaved([]);
    setCompare([]);
    setShelf({});
    setRoutineLog({});
    setCustom([]);
  }, []);

  const signOut = useCallback(
    async (options?: { discard?: boolean }): Promise<SignOutResult> => {
      const c = controllerRef.current;
      if (c && options?.discard) c.discardAll();
      if (c && c.pending() > 0) await c.flush();
      if (c && c.pending() > 0) return { ok: false, unsaved: c.pending() };

      // Nothing unsaved: remove this account's private data from the browser, then sign out.
      const uid = uidRef.current;
      clearAccountKeys(uid);
      clearPrivateState();
      controllerRef.current = null;
      uidRef.current = null;
      setSync(IDLE);
      await supabase?.auth.signOut();
      setUser(null);
      return { ok: true };
    },
    [supabase, clearPrivateState],
  );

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
      sync,
      resolveConflict,
      discardRejected,
      discardUnsaved,
      routineLog,
      toggleRoutineCheck,
      compare,
      toggleCompare,
      clearCompare: () => setCompare([]),
      signOut,
      resetAll: () => {
        clearPrivateState();
      },
    }),
    [ready, user, profile, updateProfile, saved, toggleSaved, shelf, setShelfEntry, custom, addCustom, updateCustom, removeCustom, sync, resolveConflict, discardRejected, discardUnsaved, routineLog, toggleRoutineCheck, compare, toggleCompare, signOut, clearPrivateState],
  );

  return <ProfileContext.Provider value={value}>{children}</ProfileContext.Provider>;
}

export function useProfile() {
  const ctx = useContext(ProfileContext);
  if (!ctx) throw new Error('useProfile must be used inside <ProfileProvider>');
  return ctx;
}
