// Abuse limits for the chat, without storing IP addresses.
//
// - Per client: a random ID the browser makes for itself (not linked to a person or account).
//   It's kept in memory only and forgotten after an hour.
// - Global: a cap on messages per hour across all visitors, to protect the API budget.
//
// Limits: counters live in one server process, so they reset on restart and aren't shared across
// servers. A visitor who clears their browser storage gets a new client ID, which is why the global cap matters.

export type LimitResult = { ok: true } | { ok: false; reason: 'client' | 'global' };

export type LimiterOptions = {
  perClientPerHour: number;
  globalPerHour: number;
  now?: () => number;
};

const HOUR = 60 * 60 * 1000;
const ID_PATTERN = /^[A-Za-z0-9-]{16,64}$/;

export function validClientId(id: unknown): id is string {
  return typeof id === 'string' && ID_PATTERN.test(id);
}

export function createLimiter(opts: LimiterOptions) {
  const now = opts.now ?? (() => Date.now());
  const clients = new Map<string, { count: number; reset: number }>();
  let global = { count: 0, reset: 0 };

  function sweep(t: number) {
    for (const [id, v] of clients) if (v.reset <= t) clients.delete(id);
  }

  return {
    /** Counts one message. Call only for requests that will actually reach the model. */
    check(clientId: string | null): LimitResult {
      const t = now();
      sweep(t);
      if (global.reset <= t) global = { count: 0, reset: t + HOUR };
      if (global.count >= opts.globalPerHour) return { ok: false, reason: 'global' };

      const key = validClientId(clientId) ? clientId : 'unidentified';
      const entry = clients.get(key) ?? { count: 0, reset: t + HOUR };
      if (entry.count >= opts.perClientPerHour) return { ok: false, reason: 'client' };

      entry.count += 1;
      clients.set(key, entry);
      global.count += 1;
      return { ok: true };
    },
    /** For tests. */
    size: () => clients.size,
  };
}

export const chatLimiter = createLimiter({ perClientPerHour: 30, globalPerHour: 300 });
