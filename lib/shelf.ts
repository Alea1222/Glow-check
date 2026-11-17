import { groupOf } from './constants';

// My Shelf: a personal view of saved products.
// The saved list (the heart button) is still the source of truth for what is on
// the shelf. The shelf only adds two things for each saved product:
//   - a status: owned, using, or later (default: later)
//   - a routine: morning and/or evening. Only "using" products have one.
//
// Rules (shared by the Shelf page and product pages):
//   - Assigning a routine marks the product "using".
//   - Only "using" keeps a routine. Owned or later clears it.
//   - "Using" products also count as owned (see filterIds).

export const SHELF_STATUSES = ['owned', 'using', 'later'] as const;
export type ShelfStatus = (typeof SHELF_STATUSES)[number];

export const ROUTINES = ['morning', 'evening'] as const;
export type Routine = (typeof ROUTINES)[number];

export const SHELF_FILTERS = ['all', ...SHELF_STATUSES] as const;
export type ShelfFilter = (typeof SHELF_FILTERS)[number];

/**
 * left: how much of the product is left, 0–100, set by the user (owned and using only).
 * watchFrom: the lowest price when the user started watching it (wishlist only).
 */
export type ShelfEntry = { status: ShelfStatus; routine: Routine[]; left?: number; watchFrom?: number };
export type Shelf = Record<string, ShelfEntry>;

export const DEFAULT_ENTRY: ShelfEntry = { status: 'later', routine: [] };

/** The shelf info for one product. Saved products with no entry are "later". */
export function entryFor(shelf: Shelf, id: string): ShelfEntry {
  return shelf[id] ?? DEFAULT_ENTRY;
}

/** Changing the status. Only "using" keeps a routine; owned and later clear it. */
export function withStatus(entry: ShelfEntry, status: ShelfStatus): ShelfEntry {
  const next: ShelfEntry = { status, routine: status === 'using' ? entry.routine : [] };
  // "How much is left" only means something for products you have; a price watch only for the wishlist.
  if (status !== 'later' && entry.left !== undefined) next.left = entry.left;
  if (status === 'later' && entry.watchFrom !== undefined) next.watchFrom = entry.watchFrom;
  return next;
}

/** Turning a routine on or off. Assigning one marks the product "using". */
export function withRoutine(entry: ShelfEntry, routine: Routine): ShelfEntry {
  const on = entry.routine.includes(routine);
  const next = on ? entry.routine.filter((r) => r !== routine) : [...entry.routine, routine];
  const ordered = ROUTINES.filter((r) => next.includes(r));
  const status = ordered.length > 0 ? 'using' : entry.status;
  return { ...withStatus(entry, status), routine: ordered };
}

/**
 * Cleans up shelf data read from storage. Drops entries for products that are
 * not saved, unknown statuses and routines, and anything that isn't an object.
 * Missing data is fine: it simply means "later, no routine".
 */
export function sanitizeShelf(raw: unknown, savedIds: string[]): Shelf {
  const out: Shelf = {};
  if (!raw || typeof raw !== 'object') return out;
  const saved = new Set(savedIds);
  for (const [id, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!saved.has(id) || !value || typeof value !== 'object') continue;
    const v = value as { status?: unknown; routine?: unknown };
    const status = (SHELF_STATUSES as readonly unknown[]).includes(v.status) ? (v.status as ShelfStatus) : 'later';
    const routines = Array.isArray(v.routine) ? (v.routine as unknown[]) : [];
    const routine = ROUTINES.filter((r) => routines.includes(r));
    const entry: ShelfEntry = { status, routine };
    const left = (v as { left?: unknown }).left;
    if (typeof left === 'number' && Number.isFinite(left)) entry.left = Math.round(Math.min(100, Math.max(0, left)));
    const watchFrom = (v as { watchFrom?: unknown }).watchFrom;
    if (typeof watchFrom === 'number' && Number.isFinite(watchFrom) && watchFrom > 0) entry.watchFrom = watchFrom;
    out[id] = withStatus(entry, status);
  }
  return out;
}

/**
 * The product page's choice of when to use a product. "Both" means morning and evening.
 * It maps onto the same routine list as before, so the Shelf page stays in sync.
 */
export const ROUTINE_CHOICES = ['morning', 'evening', 'both'] as const;
export type RoutineChoice = (typeof ROUTINE_CHOICES)[number];

export function choiceOf(entry: ShelfEntry): RoutineChoice | null {
  const has = (r: Routine) => entry.routine.includes(r);
  if (has('morning') && has('evening')) return 'both';
  if (has('morning')) return 'morning';
  if (has('evening')) return 'evening';
  return null;
}

/** Sets when a product is used. Choosing a routine always means "using". */
export function withRoutineChoice(entry: ShelfEntry, choice: RoutineChoice): ShelfEntry {
  const routine: Routine[] = choice === 'both' ? ['morning', 'evening'] : [choice];
  return { ...withStatus(entry, 'using'), routine };
}

// ---- how much is left, and price watch ----

/** Below this much left, a product counts as running low. */
export const LOW_AT = 20;

/** Sets how much is left (0–100). Only for products you have; wishlist items ignore it. */
export function withLeft(entry: ShelfEntry, left: number): ShelfEntry {
  if (entry.status === 'later') return entry;
  return { ...entry, left: Math.round(Math.min(100, Math.max(0, left))) };
}

/** True when the user said there is little left. Unknown amounts are never "low". */
export function isLow(entry: ShelfEntry): boolean {
  return entry.status !== 'later' && entry.left !== undefined && entry.left < LOW_AT;
}

/** Starts (with today's lowest price) or stops watching the price of a wishlist product. */
export function withWatch(entry: ShelfEntry, lowestNow: number | null): ShelfEntry {
  if (entry.status !== 'later') return entry;
  const { watchFrom: _old, ...rest } = entry;
  return lowestNow === null ? rest : { ...rest, watchFrom: lowestNow };
}

/** How the lowest price changed since the user started watching. Negative = cheaper now. */
export function priceChange(entry: ShelfEntry, lowestNow: number): number | null {
  if (entry.watchFrom === undefined) return null;
  return Math.round((lowestNow - entry.watchFrom) * 100) / 100;
}

/** Same rule as the Shelf page: only "using" keeps a routine. */
export function withCollectionStatus(entry: ShelfEntry, status: ShelfStatus): ShelfEntry {
  return withStatus(entry, status);
}

/** Products on the shelf, filtered by status. Order is kept.
 *  "owned" means the whole collection: owned AND currently using products. */
export function filterIds(ids: string[], shelf: Shelf, filter: ShelfFilter): string[] {
  if (filter === 'all') return ids;
  return ids.filter((id) => {
    const s = entryFor(shelf, id).status;
    return filter === 'owned' ? s === 'owned' || s === 'using' : s === filter;
  });
}

/** Which products belong to each routine. Only "using" products appear. */
export function routineGroups(ids: string[], shelf: Shelf): Record<Routine, string[]> {
  const groups: Record<Routine, string[]> = { morning: [], evening: [] };
  for (const id of ids) {
    const e = entryFor(shelf, id);
    if (e.status !== 'using') continue;
    for (const r of e.routine) groups[r].push(id);
  }
  return groups;
}

// ---- category browsing ----

/** Category tabs on the Shelf. Names match the app's category groups. */
export const SHELF_CATEGORIES = ['Skincare', 'Makeup', 'Hair', 'Body'] as const;
export type ShelfCategory = (typeof SHELF_CATEGORIES)[number];

export const SHELF_CATEGORY_LABEL: Record<ShelfCategory, string> = {
  Skincare: 'Skincare',
  Makeup: 'Makeup',
  Hair: 'Haircare',
  Body: 'Body care',
};

/** The category group a product belongs to (e.g. "Moisturizer" → "Skincare"). */
export function shelfCategoryOf(product: { category: string }): ShelfCategory {
  return groupOf(product.category) as ShelfCategory;
}

/**
 * The products to show on the Shelf: status and category filters together.
 * Order is kept. Categories with no items simply don't appear as tabs.
 */
export function visibleShelfIds(
  items: { id: string; category: string }[],
  shelf: Shelf,
  status: ShelfFilter,
  category: ShelfCategory | 'all',
): string[] {
  return items
    .filter((item) => category === 'all' || shelfCategoryOf(item) === category)
    .map((item) => item.id)
    .filter((id) => filterIds([id], shelf, status).length === 1);
}

/** Categories that have at least one saved product, in a fixed order. */
export function categoriesWithItems(items: { id: string; category: string }[]): ShelfCategory[] {
  const present = new Set(items.map((i) => shelfCategoryOf(i)));
  return SHELF_CATEGORIES.filter((c) => present.has(c));
}

// ---- display wording (the stored status values never change) ----

export const STATUS_LABEL: Record<ShelfStatus, string> = {
  owned: 'Owned',
  using: 'Currently using',
  later: 'Wishlist', // stored as "later"
};

export const CHOICE_LABEL: Record<RoutineChoice, string> = {
  morning: 'Morning',
  evening: 'Evening',
  both: 'Morning & evening',
};

/** A short line describing a shelf entry, e.g. "Currently using · Morning". */
export function describeEntry(entry: ShelfEntry): string {
  const choice = entry.status === 'using' ? choiceOf(entry) : null;
  return choice ? `${STATUS_LABEL[entry.status]} · ${CHOICE_LABEL[choice]}` : STATUS_LABEL[entry.status];
}
