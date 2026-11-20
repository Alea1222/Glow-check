// Types for seed-core.mjs, so tests/seed.test.ts can import it.
export type SeedPlan = {
  update: string[];
  add: string[];
  untouched: string[];
  removeSamples: string[];
  keepSavedSamples: string[];
  oldChildIds: Record<string, number[]>;
  newChildRows: Record<string, Record<string, unknown>[]>;
};
export function plan(db: unknown, products: unknown[]): Promise<SeedPlan>;
export function apply(db: unknown, products: unknown[], plan: SeedPlan, now?: string): Promise<void>;
export function describe(plan: SeedPlan): string;
