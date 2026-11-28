'use client';

// My Routine: morning and evening steps, built from the "Using now" shelf.
// The header is a sky that changes from sunrise to night. Check off each product;
// finishing a routine counts toward a streak (lib/routine.ts).

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useProfile } from '@/components/ProfileProvider';
import { Bottle } from '@/components/Bottle';
import { CheckIcon } from '@/components/Icons';
import { dayKey, dayOf, recentDays, routineSteps, routineTips, streak, unscheduled } from '@/lib/routine';
import { CHOICE_LABEL, ROUTINE_CHOICES, entryFor, isLow, withRoutineChoice, type Routine } from '@/lib/shelf';
import { allProductsOf, isCustomProduct, savedItemsOf } from '@/lib/custom';
import { AddToShelfSheet } from '@/components/AddToShelfSheet';
import type { Product } from '@/lib/types';

const TITLE: Record<Routine, string> = { morning: 'Morning routine', evening: 'Evening routine' };

export function RoutineView({ products }: { products: Product[] }) {
  const { saved, shelf, ready, setShelfEntry, routineLog, toggleRoutineCheck, custom } = useProfile();
  const [when, setWhen] = useState<Routine>('morning');
  const [today, setToday] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const all = allProductsOf(products, custom);

  // Open on the routine that fits the time of day. Done after loading, so the server and browser agree.
  useEffect(() => {
    const now = new Date();
    setWhen(now.getHours() >= 15 || now.getHours() < 4 ? 'evening' : 'morning');
    setToday(dayKey(now));
  }, []);

  // Every saved product. One we can't find shows as a placeholder rather than vanishing.
  const items = savedItemsOf(saved, all);
  const steps = routineSteps(items, shelf, when);
  const loose = unscheduled(items, shelf);
  const tips = routineTips(steps, when);
  const day = today ? dayOf(routineLog, today) : null;
  const ids = steps.map((s) => s.item.id);
  const done = day?.done.includes(when) ?? false;
  const run = today ? streak(routineLog, today) : 0;
  const week = today ? recentDays(routineLog, today) : [];
  const anyUsing = items.some((p) => entryFor(shelf, p.id).status === 'using');
  const am = when === 'morning';

  return (
    <div className="flex flex-col pb-16">
      {/* sky */}
      <section
        className={`relative overflow-hidden px-5 pb-8 pt-10 transition-colors duration-500 md:px-10 md:pt-14 ${am ? 'bg-dawn text-dawn-ink' : 'bg-dusk text-dusk-ink'}`}
      >
        <span
          aria-hidden
          className={`absolute right-5 top-6 h-12 w-12 rounded-full transition-all duration-500 md:right-12 md:h-24 md:w-24 ${
            am ? 'bg-dawn-sun shadow-[0_0_0_14px_rgba(255,182,72,.25),0_0_0_30px_rgba(255,182,72,.12)]' : 'bg-dusk-moon shadow-[inset_-14px_-6px_0_0_#1D2147]'
          }`}
        />
        {!am && (
          <span aria-hidden className="absolute inset-0 opacity-70 [background-image:radial-gradient(1.5px_1.5px_at_20%_30%,#fff,transparent),radial-gradient(1px_1px_at_45%_18%,#fff,transparent),radial-gradient(1.5px_1.5px_at_70%_60%,#fff,transparent),radial-gradient(1px_1px_at_30%_75%,#fff,transparent),radial-gradient(1px_1px_at_85%_80%,#fff,transparent)]" />
        )}
        <div className="relative flex max-w-3xl flex-col gap-3 pr-14 md:pr-0">
          <p className="text-[13px] font-semibold opacity-75">
            {today ? new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' }) : ' '}
          </p>
          <h1 className="font-display text-[44px] font-extrabold leading-[0.95] tracking-[-0.04em] md:text-[72px]">{TITLE[when]}</h1>
          <div role="group" aria-label="Choose a routine" className="mt-2 inline-flex self-start rounded-full bg-black/10 p-1">
            {(['morning', 'evening'] as const).map((r) => (
              <button
                key={r}
                type="button"
                aria-pressed={when === r}
                onClick={() => setWhen(r)}
                className={`rounded-full px-4 py-1.5 text-[14px] font-bold ${when === r ? 'bg-white/90 text-ink' : ''}`}
              >
                {r === 'morning' ? 'Morning' : 'Evening'}
              </button>
            ))}
          </div>
        </div>
      </section>

      <div className="mx-auto flex w-full max-w-3xl flex-col gap-10 px-5 pt-8 md:px-10">
        <div>
          <button type="button" onClick={() => setAdding(true)} className="btn-secondary">
            Add a product
          </button>
        </div>

        {ready && !anyUsing ? (
          <div className="flex flex-col items-start gap-4 border-y border-line py-10">
            <h2 className="font-display text-[28px] font-bold tracking-[-0.02em]">Your routine starts on your shelf</h2>
            <p className="max-w-md text-muted">Put the products you use every day on the Using now shelf. They’ll show up here as steps, in the right order.</p>
            <Link href="/saved" className="btn-primary px-8">
              Go to my shelf
            </Link>
          </div>
        ) : (
          <>
            {/* streak */}
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex gap-1.5" aria-hidden>
                {week.map((d) => (
                  <span key={d.key} className={`h-6 w-6 rounded-md border ${d.done ? 'border-good bg-good' : 'border-line bg-soft'}`} />
                ))}
              </div>
              <p className="text-[15px] font-semibold">
                {run > 0 ? `${run}-day streak` : 'Finish a routine to start a streak'}
                {run > 0 && day && day.done.length === 0 && <span className="font-normal text-muted"> · finish one today to keep it</span>}
              </p>
            </div>

            {/* steps */}
            {steps.length === 0 ? (
              <p className="border-y border-line py-8 text-muted">Nothing in your {when} routine yet. Add a product below, or choose a time for it on your shelf.</p>
            ) : (
              <ol className="flex flex-col">
                {steps.map(({ item: p, step }, i) => {
                  const checked = day?.[when].includes(p.id) ?? false;
                  const low = isLow(entryFor(shelf, p.id));
                  return (
                    <li key={p.id} className="relative grid grid-cols-[44px_1fr_auto] items-center gap-4 border-b border-line py-4 last:border-0">
                      <button
                        type="button"
                        aria-pressed={checked}
                        aria-label={`${checked ? 'Uncheck' : 'Check off'} ${step.label}: ${p.name}`}
                        onClick={() => toggleRoutineCheck(when, p.id, ids)}
                        className={`flex h-11 w-11 items-center justify-center rounded-full border-2 font-bold transition-colors ${
                          checked ? 'border-good bg-good text-white' : 'border-ink text-ink hover:bg-soft'
                        }`}
                      >
                        {checked ? <CheckIcon size={20} /> : i + 1}
                      </button>
                      <div className="flex min-w-0 flex-col">
                        <span className={`font-display text-[20px] font-bold leading-tight ${checked ? 'text-muted line-through decoration-2' : ''}`}>{step.label}</span>
                        {isCustomProduct(p) || p.unavailable ? (
                          <span className="truncate text-sm text-muted">
                            {p.brand ? `${p.brand} · ` : ''}
                            {p.name}
                            {isCustomProduct(p) && ' · entered by you'}
                          </span>
                        ) : (
                          <Link href={`/p/${p.id}`} className="truncate text-sm text-muted hover:text-ink">
                            {p.brand} · {p.name}
                          </Link>
                        )}
                        {low && <span className="mt-1 text-xs font-bold text-warn">Running low</span>}
                      </div>
                      <Bottle product={p} left={entryFor(shelf, p.id).left} height={60} />
                    </li>
                  );
                })}
              </ol>
            )}

            {done && (
              <p role="status" className="rounded-md bg-good-tint px-4 py-3 font-semibold text-good-dark">
                {am ? 'Morning routine done. Have a good day.' : 'Evening routine done. Good night.'}
              </p>
            )}

            {tips.length > 0 && (
              <ul className="flex flex-col gap-2">
                {tips.map((t) => (
                  <li key={t.text} className={`text-[15px] ${t.kind === 'heads-up' ? 'text-warn' : 'text-muted'}`}>
                    {t.text}
                  </li>
                ))}
              </ul>
            )}

            {loose.length > 0 && (
              <section aria-label="Not in a routine yet" className="flex flex-col gap-4 border-t border-ink pt-6">
                <div>
                  <h2 className="font-display text-[24px] font-bold tracking-[-0.02em]">Not in a routine yet</h2>
                  <p className="text-sm text-muted">You’re using these. When do you use them?</p>
                </div>
                <ul className="flex flex-col gap-4">
                  {loose.map((p) => (
                    <li key={p.id} className="flex items-center gap-4">
                      <Bottle product={p} height={52} className="shrink-0" />
                      <div className="flex min-w-0 flex-1 flex-col gap-2">
                      <span className="text-[15px] font-semibold leading-snug">{p.name}</span>
                      <div className="flex flex-wrap gap-2">
                        {ROUTINE_CHOICES.map((c) => (
                          <button key={c} type="button" onClick={() => setShelfEntry(p.id, withRoutineChoice(entryFor(shelf, p.id), c))} className="chip">
                            {c === 'both' ? 'Both' : CHOICE_LABEL[c]}
                          </button>
                        ))}
                      </div>
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            <Link href="/saved" className="self-start text-sm font-semibold text-ink underline underline-offset-4 hover:text-brand">
              Change what’s on my shelf
            </Link>
          </>
        )}
      </div>

      <AddToShelfSheet open={adding} onClose={() => setAdding(false)} products={all} />
    </div>
  );
}
