'use client';

// The extra home page sections. Each hides itself when it has nothing real to show.
//   RoutineToday  – today's morning or evening routine, check-offs, streak, running low (shelf users)
//   FillRoutine   – basic steps missing from the routine (shelf users)
//   QuizCard      – for people who haven't taken the quiz yet
//   StarterRoutine – best match for cleanse / moisturize / sunscreen, added in one tap (nobody using anything yet)
//   RecentlyViewed – products opened in this browser
//   SpendLess     – cheaper picks with a shared key ingredient
//   UnderBudget   – best products at $15 or less
//   AwardWinners  – products with checked awards
//   WorthReading  – real articles, linked (never copied)

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useProfile } from '../ProfileProvider';
import { Bottle } from '../Bottle';
import { CheckIcon, ChevronIcon } from '../Icons';
import { Thumb } from '../ProductBits';
import { SaveButton } from '../SaveButton';
import { awardWinners, routineGaps, spendLess, starterRoutine, underBudget } from '@/lib/home';
import { readRecent } from '@/lib/recent';
import { dayKey, dayOf, routineSteps, streak } from '@/lib/routine';
import { lowestPrice } from '@/lib/scoring';
import { entryFor, isLow, withRoutineChoice, type Routine } from '@/lib/shelf';
import { slugify } from '@/lib/constants';
import type { Award, Product } from '@/lib/types';
import articlesData from '@/data/articles.json';

type Article = { title: string; source: string; url: string; topic: string };

/** The same header on every home section: title, a short line under it, and an optional link. */
export function SectionHead({ title, sub, href, link, dark = false }: { title: string; sub?: string; href?: string; link?: string; dark?: boolean }) {
  return (
    <div className="flex items-end justify-between gap-4">
      <div className="min-w-0">
        <h2 className="font-display text-[23px] font-bold leading-tight tracking-[-0.02em] md:text-[28px]">{title}</h2>
        {sub && <p className={`mt-1 text-sm ${dark ? 'text-[#BDBDBD]' : 'text-muted'}`}>{sub}</p>}
      </div>
      {href && link && (
        <Link href={href} className="shrink-0 text-sm font-semibold underline underline-offset-4">
          {link}
        </Link>
      )}
    </div>
  );
}

/** Small card used in the horizontal rows. */
function MiniCard({ p, children }: { p: Product; children?: React.ReactNode }) {
  return (
    <div className="relative w-[164px] shrink-0 md:w-[200px]">
      <SaveButton productId={p.id} name={p.name} className="right-2 top-2" />
      <Link href={`/p/${p.id}`} className="group flex flex-col gap-2">
        <div className="overflow-hidden rounded-2xl">
          <Thumb p={p} className="h-[170px] w-full transition-transform duration-300 group-hover:scale-[1.03] md:h-[200px]" />
        </div>
        <p className="text-[13px] text-muted">{p.brand}</p>
        <p className="line-clamp-2 font-display text-[17px] font-bold leading-tight">{p.name}</p>
        {children}
      </Link>
    </div>
  );
}

const Row = ({ children }: { children: React.ReactNode }) => (
  <div className="no-scrollbar -mx-5 mt-4 flex gap-4 overflow-x-auto px-5 pb-2 md:-mx-10 md:px-10">{children}</div>
);

// ---- shelf users ----

export function RoutineToday({ products }: { products: Product[] }) {
  const { saved, shelf, routineLog, toggleRoutineCheck } = useProfile();
  const [when, setWhen] = useState<Routine | null>(null);
  const [today, setToday] = useState<string | null>(null);
  useEffect(() => {
    const now = new Date();
    setWhen(now.getHours() >= 15 || now.getHours() < 4 ? 'evening' : 'morning');
    setToday(dayKey(now));
  }, []);
  if (!when || !today) return null;

  const items = saved.map((id) => products.find((p) => p.id === id)).filter(Boolean) as Product[];
  const steps = routineSteps(items, shelf, when);
  const other: Routine = when === 'morning' ? 'evening' : 'morning';
  const shown = steps.length > 0 ? when : routineSteps(items, shelf, other).length > 0 ? other : null;
  if (!shown) return null;
  const list = shown === when ? steps : routineSteps(items, shelf, other);
  const ids = list.map((s) => s.item.id);
  const day = dayOf(routineLog, today);
  const doneCount = ids.filter((id) => day[shown].includes(id)).length;
  const run = streak(routineLog, today);
  const low = items.filter((p) => isLow(entryFor(shelf, p.id)));
  const am = shown === 'morning';

  return (
    <section id="routine-today" aria-label="Your routine today" className="scroll-mt-28 px-5 md:px-10">
      <div className={`overflow-hidden rounded-2xl ${am ? 'bg-dawn text-dawn-ink' : 'bg-dusk text-dusk-ink'}`}>
        <div className="flex items-start justify-between gap-4 px-5 pt-5 md:px-8 md:pt-7">
          <div>
            <p className="text-[12px] font-bold uppercase tracking-[0.14em] opacity-70">Your routine today</p>
            <h2 className="mt-1 font-display text-[26px] font-extrabold leading-none tracking-[-0.03em]">
              {am ? 'Morning' : 'Evening'} · {doneCount} of {ids.length} done
            </h2>
            {run > 0 && <p className="mt-2 text-sm font-semibold opacity-80">{run}-day streak</p>}
          </div>
          <span aria-hidden className={`mt-1 h-12 w-12 shrink-0 rounded-full ${am ? 'bg-dawn-sun shadow-[0_0_0_10px_rgba(255,182,72,.25)]' : 'bg-dusk-moon shadow-[inset_-12px_-5px_0_0_#1D2147]'}`} />
        </div>
        <ul className="no-scrollbar flex gap-3 overflow-x-auto px-5 pb-5 pt-4 md:px-8 md:pb-7">
          {list.map(({ item: p, step }) => {
            const checked = day[shown].includes(p.id);
            return (
              <li key={p.id} className="shrink-0">
                <button
                  type="button"
                  aria-pressed={checked}
                  aria-label={`${checked ? 'Uncheck' : 'Check off'} ${step.label}: ${p.name}`}
                  onClick={() => toggleRoutineCheck(shown, p.id, ids)}
                  className={`flex w-[188px] items-center gap-3 rounded-2xl p-3 text-left transition-colors ${checked ? 'bg-white/90 text-ink' : 'bg-white/20 hover:bg-white/30'}`}
                >
                  <Bottle product={p} height={48} />
                  <span className="min-w-0">
                    <span className={`block text-sm font-bold ${checked ? 'line-through decoration-2' : ''}`}>{step.label}</span>
                    <span className="flex items-center gap-1 text-xs opacity-80">{checked ? <><CheckIcon size={12} /> Done</> : 'Tap when done'}</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
        {low.length > 0 && (
          <div className="border-t border-current/10 bg-black/10 px-5 py-3 text-sm md:px-8">
            <strong>Running low:</strong>{' '}
            {low.map((p, i) => (
              <span key={p.id}>
                {i > 0 && ', '}
                {p.name} (${lowestPrice(p).price.toFixed(2)} at {lowestPrice(p).store})
              </span>
            ))}
          </div>
        )}
        <Link href="/routine" className="flex items-center justify-between bg-black/10 px-5 py-3 text-sm font-bold md:px-8">
          Open my routine <ChevronIcon />
        </Link>
      </div>
    </section>
  );
}

export function FillRoutine({ products }: { products: Product[] }) {
  const { saved, shelf } = useProfile();
  const gaps = routineGaps(products, saved, shelf);
  if (gaps.length === 0) return null;
  return (
    <section id="fill-routine" aria-label="Fill your routine" className="scroll-mt-28 px-5 md:px-10">
      <SectionHead title="Fill your routine" sub="Basic steps your routine doesn’t have yet." />
      <ul className="mt-4 divide-y divide-line overflow-hidden rounded-2xl border border-line">
        {gaps.map((g) => (
          <li key={`${g.routine}-${g.label}`}>
            <Link href={`/c/${slugify(g.category)}`} className="flex items-center gap-4 px-4 py-3.5 hover:bg-soft">
              <span aria-hidden className={`h-9 w-9 shrink-0 rounded-full ${g.routine === 'morning' ? 'bg-dawn' : 'bg-dusk'}`} />
              <span className="min-w-0 flex-1">
                <span className="block text-[15px] font-bold">Add a {g.label.toLowerCase()}</span>
                <span className="block text-[13px] text-muted">
                  {g.routine === 'morning' ? 'Morning' : 'Evening'} · {g.why}
                </span>
              </span>
              <span className="shrink-0 text-sm font-semibold">{g.available > 0 ? `See ${g.available}` : 'Soon'}</span>
              <ChevronIcon className="shrink-0 text-muted" />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function QuizCard() {
  const { profile, ready } = useProfile();
  if (!ready || profile.onboarded) return null;
  return (
    <section id="quiz" aria-label="Take the quiz" className="scroll-mt-28 px-5 md:px-10">
      <Link href="/onboarding" className="flex items-center justify-between gap-4 rounded-2xl bg-lilac px-5 py-5 md:px-8">
        <span>
          <span className="block font-display text-[22px] font-extrabold leading-tight tracking-[-0.02em]">Take the 1-minute quiz</span>
          <span className="mt-1 block text-[15px] text-ink/70">Tell us about your skin and we’ll match every product to you.</span>
        </span>
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-ink text-white">
          <ChevronIcon size={20} />
        </span>
      </Link>
    </section>
  );
}

const WHEN: Record<string, string> = { both: 'Morning & night', morning: 'Morning', evening: 'Night' };

export function StarterRoutine({ products }: { products: Product[] }) {
  const { profile, shelf, saved, toggleSaved, setShelfEntry, ready } = useProfile();
  if (!ready) return null;
  const picks = starterRoutine(products, profile, shelf);
  if (!picks) return null;
  const total = picks.reduce((s, x) => s + lowestPrice(x.product).price, 0);
  const choiceOf = (r: Routine[]) => (r.length === 2 ? 'both' : r[0]);

  // Adds all three to the shelf as "using", each in the routine it belongs to.
  // The routine card then takes this card's place.
  const addAll = () => {
    for (const x of picks) {
      if (!saved.includes(x.product.id)) toggleSaved(x.product.id);
      setShelfEntry(x.product.id, withRoutineChoice(entryFor(shelf, x.product.id), choiceOf(x.routines)));
    }
  };

  return (
    <section id="starter-routine" aria-label="Start a simple routine" className="scroll-mt-28 px-5 md:px-10">
      <SectionHead title="Start a simple routine" sub={profile.onboarded ? 'Three basic steps, with your best match for each.' : 'Three basic steps, with our best match for each. Take the quiz to make them yours.'} />
      <div className="mt-4 overflow-hidden rounded-2xl border border-line">
        <ol className="divide-y divide-line">
          {picks.map((x, i) => (
            <li key={x.product.id}>
              <Link href={`/p/${x.product.id}`} className="flex items-center gap-3.5 px-4 py-3 hover:bg-soft">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-[1.5px] border-ink font-display text-sm font-extrabold">{i + 1}</span>
                <Thumb p={x.product} className="h-14 w-12 shrink-0 rounded-lg" />
                <span className="min-w-0 flex-1">
                  <span className="block text-[12px] font-bold uppercase tracking-[0.08em] text-muted">
                    {x.label} · {WHEN[choiceOf(x.routines)]}
                  </span>
                  <span className="block truncate text-[15px] font-bold">{x.product.name}</span>
                  <span className="block text-[13px] text-muted">
                    {x.product.brand} · ${lowestPrice(x.product).price.toFixed(2)} · {x.match}% match
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ol>
        <div className="flex items-center justify-between gap-3 bg-soft px-4 py-3">
          <span className="text-sm">
            <strong>${total.toFixed(2)}</strong> <span className="text-muted">for all three</span>
          </span>
          <button type="button" onClick={addAll} className="btn-primary h-10 px-5 text-sm">
            Add to my shelf
          </button>
        </div>
      </div>
    </section>
  );
}

export function RecentlyViewed({ products }: { products: Product[] }) {
  const [ids, setIds] = useState<string[]>([]);
  useEffect(() => setIds(readRecent()), []);
  const items = ids.map((id) => products.find((p) => p.id === id)).filter(Boolean) as Product[];
  if (items.length < 2) return null;
  return (
    <section id="recently-viewed" aria-label="Recently viewed" className="scroll-mt-28 px-5 md:px-10">
      <SectionHead title="Recently viewed" />
      <Row>
        {items.map((p) => (
          <MiniCard key={p.id} p={p}>
            <p className="text-sm">
              {p.prices.length > 0 ? <><strong>${lowestPrice(p).price.toFixed(2)}</strong> <span className="text-muted">{lowestPrice(p).store}</span></> : <span className="text-muted">Price not checked</span>}
            </p>
          </MiniCard>
        ))}
      </Row>
    </section>
  );
}

// ---- everyone ----

export function SpendLess({ products }: { products: Product[] }) {
  const picks = spendLess(products);
  if (picks.length === 0) return null;
  return (
    <section id="spend-less" aria-label="Spend less" className="scroll-mt-28 px-5 md:px-10">
      <SectionHead title="Spend less" sub="Cheaper picks that share a key ingredient and score nearly as well." />
      <Row>
        {picks.map(({ from, dupe }) => (
          <Link key={from.id} href={`/p/${dupe.product.id}`} className="flex w-[300px] shrink-0 flex-col gap-3 rounded-3xl bg-mint p-4 md:w-[340px]">
            <div className="flex items-center gap-3">
              <div className="flex-1">
                <Thumb p={from} className="h-[110px] w-full rounded-2xl opacity-80" />
                <p className="mt-2 line-clamp-1 text-xs text-ink/60">{from.brand}</p>
                <p className="text-sm text-ink/60 line-through">${lowestPrice(from).price.toFixed(2)}</p>
              </div>
              <ChevronIcon size={22} className="shrink-0 text-good" />
              <div className="flex-1">
                <Thumb p={dupe.product} className="h-[110px] w-full rounded-2xl" />
                <p className="mt-2 line-clamp-1 text-xs font-semibold">{dupe.product.brand}</p>
                <p className="text-sm font-bold">${lowestPrice(dupe.product).price.toFixed(2)}</p>
              </div>
            </div>
            <p className="font-display text-[17px] font-bold leading-snug">
              Love {from.name}? Try {dupe.product.name}.
            </p>
            <p className="flex flex-wrap items-center gap-2 text-sm">
              <span className="rounded-full bg-good px-2.5 py-1 text-xs font-bold text-white">Save ${dupe.save.toFixed(2)}</span>
              <span className="text-ink/70">Both have {dupe.shared}</span>
            </p>
          </Link>
        ))}
      </Row>
    </section>
  );
}

export function UnderBudget({ products }: { products: Product[] }) {
  const picks = underBudget(products, 15);
  if (picks.length === 0) return null;
  return (
    <section id="under-15" aria-label="Great under $15" className="scroll-mt-28 px-5 md:px-10">
      <SectionHead title="Great under $15" sub="Our best-scoring products that cost less." />
      <Row>
        {picks.map((p) => (
          <MiniCard key={p.id} p={p}>
            <p className="text-sm">
              {p.prices.length > 0 ? <><strong>${lowestPrice(p).price.toFixed(2)}</strong> <span className="text-muted">{lowestPrice(p).store}</span></> : <span className="text-muted">Price not checked</span>}
            </p>
          </MiniCard>
        ))}
      </Row>
    </section>
  );
}

/** A small badge for one award. Links to where the award was announced. */
export function AwardBadge({ award }: { award: Award }) {
  return (
    <a
      href={award.url}
      target="_blank"
      rel="noopener noreferrer"
      onClick={(e) => e.stopPropagation()}
      className="inline-flex items-center gap-1.5 rounded-full bg-[#FFE9A8] px-2.5 py-1 text-xs font-bold text-[#5C4300] hover:underline"
    >
      <span aria-hidden>★</span>
      {award.name} {award.year}
    </a>
  );
}

export function AwardWinners({ products }: { products: Product[] }) {
  const picks = awardWinners(products);
  if (picks.length === 0) return null;
  return (
    <section id="award-winners" aria-label="Award winners" className="scroll-mt-28 px-5 md:px-10">
      <SectionHead title="Award winners" sub="Products that won major beauty awards. Tap a badge to see the announcement." />
      <Row>
        {picks.map((p) => (
          <MiniCard key={p.id} p={p}>
            <span className="text-xs font-bold text-[#5C4300]">
              ★ {p.awards![0].name} {p.awards![0].year}
            </span>
          </MiniCard>
        ))}
      </Row>
    </section>
  );
}

const TOPIC_TINT: Record<string, string> = { Routine: 'bg-lilac', Moisturizer: 'bg-sky', Sunscreen: 'bg-butter' };

export function WorthReading() {
  const articles = (articlesData as { articles: Article[] }).articles;
  if (articles.length === 0) return null;
  return (
    <section id="worth-reading" aria-label="Worth reading" className="scroll-mt-28 px-5 md:px-10">
      <SectionHead title="Worth reading" sub="Straight from dermatologists. Opens on their site." />
      <ul className="mt-4 grid gap-3 md:grid-cols-2">
        {articles.map((a) => (
          <li key={a.url}>
            <a href={a.url} target="_blank" rel="noopener noreferrer" className="flex h-full items-center justify-between gap-4 rounded-2xl border border-line px-5 py-4 hover:bg-soft">
              <span className="min-w-0">
                <span className={`inline-block rounded-full px-2.5 py-0.5 text-[11px] font-bold ${TOPIC_TINT[a.topic] ?? 'bg-peach'}`}>{a.topic}</span>
                <span className="mt-1.5 block font-display text-[18px] font-bold leading-snug">{a.title}</span>
                <span className="mt-0.5 block text-xs text-muted">{a.source}</span>
              </span>
              <ChevronIcon className="shrink-0" />
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
