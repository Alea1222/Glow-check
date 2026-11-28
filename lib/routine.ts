// My Routine: the morning and evening steps, built from the "Using now" shelf.
// - Each product's step comes from its category (Cleanser → Cleanse, ...).
// - Steps are sorted in the usual order: cleanse, tone, treat, moisturize, then sunscreen.
// - Checking off every product in a routine marks it done for the day; done days make a streak.
// Pure functions only, so they can be tested (tests/routine.test.ts).

import { entryFor, type Routine, type Shelf } from './shelf';

export type Step = { key: string; label: string; order: number };

// Usual order of a skincare routine. Makeup goes after skincare in the morning.
const STEP_BY_CATEGORY: Record<string, { key: string; label: string }> = {
  Cleanser: { key: 'cleanse', label: 'Cleanse' },
  Toner: { key: 'tone', label: 'Tone' },
  Exfoliant: { key: 'exfoliate', label: 'Exfoliate' },
  Serum: { key: 'treat', label: 'Treat' },
  'Eye cream': { key: 'eye', label: 'Eye cream' },
  Moisturizer: { key: 'moisturize', label: 'Moisturize' },
  'Face mask': { key: 'mask', label: 'Mask' },
  Sunscreen: { key: 'protect', label: 'Sunscreen' },
  'Lip balm': { key: 'lips', label: 'Lips' },
  Primer: { key: 'prime', label: 'Primer' },
  Foundation: { key: 'base', label: 'Foundation' },
  Concealer: { key: 'conceal', label: 'Concealer' },
};
const ORDER = Object.keys(STEP_BY_CATEGORY);

/** The routine step for a product category. Unknown categories go last as "Other". */
export function stepOf(category: string): Step {
  const i = ORDER.indexOf(category);
  if (i < 0) return { key: 'other', label: category || 'Other', order: ORDER.length };
  return { ...STEP_BY_CATEGORY[category], order: i };
}

type Item = { id: string; category: string };

/** The products in one routine, in step order. Same step: kept in the order they were saved. */
export function routineSteps<T extends Item>(items: T[], shelf: Shelf, routine: Routine): { item: T; step: Step }[] {
  return items
    .map((item, i) => ({ item, i, step: stepOf(item.category), e: entryFor(shelf, item.id) }))
    .filter((x) => x.e.status === 'using' && x.e.routine.includes(routine))
    .sort((a, b) => a.step.order - b.step.order || a.i - b.i)
    .map(({ item, step }) => ({ item, step }));
}

/** "Using now" products that aren't in the morning or the evening routine yet. */
export function unscheduled<T extends Item>(items: T[], shelf: Shelf): T[] {
  return items.filter((item) => {
    const e = entryFor(shelf, item.id);
    return e.status === 'using' && e.routine.length === 0;
  });
}

export type Tip = { text: string; kind: 'info' | 'heads-up' };

/**
 * Short, cautious notes about a routine. Only general, widely given advice:
 * sunscreen in the morning, and doubled-up steps.
 */
export function routineTips(steps: { step: Step }[], routine: Routine): Tip[] {
  const tips: Tip[] = [];
  if (steps.length === 0) return tips;
  const keys = steps.map((s) => s.step.key);
  if (routine === 'morning' && !keys.includes('protect')) {
    tips.push({ kind: 'heads-up', text: 'No sunscreen in your morning routine yet. Dermatologists recommend it every day.' });
  }
  if (routine === 'evening' && keys.includes('protect')) {
    tips.push({ kind: 'info', text: 'Sunscreen is only needed during the day. You can skip it at night.' });
  }
  const seen = new Set<string>();
  for (const s of steps) {
    if (s.step.key === 'other') continue;
    if (seen.has(s.step.key) && !tips.some((t) => t.text.startsWith(`Two or more ${s.step.label.toLowerCase()}`))) {
      tips.push({ kind: 'info', text: `Two or more ${s.step.label.toLowerCase()} products here. Most people only need one per routine.` });
    }
    seen.add(s.step.key);
  }
  return tips;
}

// ---- checking off, and streaks ----

/** One day: which products were checked off in each routine, and which routines were finished. */
export type RoutineDay = { morning: string[]; evening: string[]; done: Routine[] };
export type RoutineLog = Record<string, RoutineDay>; // key: YYYY-MM-DD, the user's local date

const EMPTY_DAY: RoutineDay = { morning: [], evening: [], done: [] };

/** The user's local date as YYYY-MM-DD. */
export function dayKey(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function dayOf(log: RoutineLog, key: string): RoutineDay {
  return log[key] ?? EMPTY_DAY;
}

/**
 * Checks a product off (or back on) for today. When every product in the routine is
 * checked, that routine is done for the day. Unchecking one makes it not done again.
 */
export function toggleCheck(log: RoutineLog, key: string, routine: Routine, productId: string, routineIds: string[]): RoutineLog {
  const day = dayOf(log, key);
  const list = day[routine].includes(productId) ? day[routine].filter((x) => x !== productId) : [...day[routine], productId];
  const complete = routineIds.length > 0 && routineIds.every((id) => list.includes(id));
  const done = complete ? Array.from(new Set([...day.done, routine])) : day.done.filter((r) => r !== routine);
  return { ...log, [key]: { ...day, [routine]: list, done } };
}

function shiftDay(key: string, by: number): string {
  const [y, m, d] = key.split('-').map(Number);
  return dayKey(new Date(y, m - 1, d + by));
}

/** True when at least one routine was finished that day. */
export const isDoneDay = (log: RoutineLog, key: string) => dayOf(log, key).done.length > 0;

/**
 * Days in a row with at least one finished routine, ending today.
 * If today isn't done yet, the streak still counts up to yesterday, so it isn't lost before bedtime.
 */
export function streak(log: RoutineLog, today: string): number {
  let key = isDoneDay(log, today) ? today : shiftDay(today, -1);
  let n = 0;
  while (isDoneDay(log, key)) {
    n++;
    key = shiftDay(key, -1);
  }
  return n;
}

/** The last `count` days ending today, oldest first, for the streak dots. */
export function recentDays(log: RoutineLog, today: string, count = 7): { key: string; done: boolean }[] {
  return Array.from({ length: count }, (_, i) => {
    const key = shiftDay(today, i - (count - 1));
    return { key, done: isDoneDay(log, key) };
  });
}

/** Cleans up a log read from storage and keeps only the last 60 days. */
export function sanitizeLog(raw: unknown, today: string): RoutineLog {
  const out: RoutineLog = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  const oldest = shiftDay(today, -60);
  const ids = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(key) || key < oldest || key > today || !value || typeof value !== 'object') continue;
    const v = value as Record<string, unknown>;
    const done = ids(v.done).filter((r): r is Routine => r === 'morning' || r === 'evening');
    out[key] = { morning: ids(v.morning), evening: ids(v.evening), done };
  }
  return out;
}
