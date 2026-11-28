// "Recently viewed": the last products opened in this browser. A convenience only, kept in
// localStorage (never sent anywhere). Every read and write is wrapped, so a blocked or
// private-mode storage just means the row doesn't show.

const KEY = 'glowcheck:recent';
const MAX = 12;

/** Adds a product to the front of the list (pure, so it can be tested). */
export function withViewed(list: string[], id: string, max = MAX): string[] {
  return [id, ...list.filter((x) => x !== id)].slice(0, max);
}

export function readRecent(): string[] {
  try {
    const v = JSON.parse(window.localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string').slice(0, MAX) : [];
  } catch {
    return [];
  }
}

export function recordView(id: string) {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(withViewed(readRecent(), id)));
  } catch {
    /* storage blocked: nothing to remember */
  }
}
