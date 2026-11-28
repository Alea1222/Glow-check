'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useProfile } from '@/components/ProfileProvider';
import { Thumb, TrustMark, VideoPoster } from '@/components/ProductBits';
import { SaveButton } from '@/components/SaveButton';
import { AwardWinners, FillRoutine, QuizCard, RecentlyViewed, RoutineToday, SectionHead, SpendLess, StarterRoutine, UnderBudget, WorthReading } from '@/components/home/HomeSections';
import { CheckIcon, ChevronIcon, PlayIcon, SearchIcon } from '@/components/Icons';
import { CATEGORY_TREE, slugify } from '@/lib/constants';
import { lowestPrice, matchFor } from '@/lib/scoring';
import type { Product } from '@/lib/types';

export function HomeView({ products }: { products: Product[] }) {
  const { profile } = useProfile();
  const router = useRouter();
  const [query, setQuery] = useState('');

  const top = useMemo(
    () => products.map((p) => ({ p, m: matchFor(p, profile).match })).sort((a, b) => b.m - a.m).slice(0, 8),
    [products, profile],
  );

  // Trending products: one independent video per product, reviews first.
  const trending = useMemo(
    () =>
      products
        .map((p) => {
          const pool = p.videos.filter((v) => !(profile.hideSponsored && v.sponsored));
          const v = pool.find((x) => x.type === 'review' && x.sponsored === false) ?? pool[0];
          return v ? { p, v } : null;
        })
        .filter(Boolean)
        .slice(0, 10) as { p: Product; v: Product['videos'][number] }[],
    [products, profile.hideSponsored],
  );

  function search(e: React.FormEvent) {
    e.preventDefault();
    const q = query.trim().toLowerCase();
    if (!q) return;
    const cat = Object.values(CATEGORY_TREE).flatMap((g) => g.subs).find((c) => q.includes(c.toLowerCase()) || c.toLowerCase().includes(q));
    if (cat) return router.push(`/c/${slugify(cat)}`);
    const hit = products.find((p) => `${p.brand} ${p.name}`.toLowerCase().includes(q));
    if (hit) return router.push(`/p/${hit.id}`);
    router.push(`/c/${slugify(query)}`);
  }

  const name = profile.displayName.trim();

  // The four big groups, each with how many products it has, which of its types are live,
  // and one product photo from each live type.
  const groups = useMemo(
    () =>
      Object.entries(CATEGORY_TREE).map(([g, { tint, subs }]) => {
        const inGroup = products.filter((p) => subs.includes(p.category));
        const live = subs.filter((c) => inGroup.some((p) => p.category === c));
        const faces = live.map((c) => inGroup.find((p) => p.category === c && p.imageUrl) ?? inGroup.find((p) => p.category === c)!).slice(0, 3);
        return { g, tint, subs, count: inGroup.length, live, faces };
      }),
    [products],
  );
  const liveTypes = groups.flatMap((x) => x.live);

  return (
    <div className="explore-warm flex flex-col">
      {/* top: a short greeting, search, and the promise in one line */}
      <section className="bg-[linear-gradient(180deg,#F6F1FF_0%,#FFFFFF_100%)] px-5 pb-6 pt-6 md:px-10 md:pb-10 md:pt-10">
        <p className="text-sm font-semibold text-muted">Hi {name || 'there'}</p>
        <h1 className="mt-1 font-display text-[28px] font-extrabold leading-[1.05] tracking-[-0.03em] md:text-[44px]">What are you shopping for?</h1>
        <form onSubmit={search} role="search" className="mt-4 max-w-xl">
          <label className="flex h-12 items-center gap-3 rounded-full border border-line bg-white px-4 text-muted shadow-[0_4px_14px_-8px_rgba(60,30,110,.35)] focus-within:border-ink">
            <SearchIcon size={18} />
            <span className="sr-only">Search a product, brand or category</span>
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search a product, brand or category"
              className="min-w-0 flex-1 bg-transparent text-[16px] text-ink outline-none placeholder:text-muted"
            />
          </label>
        </form>
        <Link href="/how-we-score" className="mt-3 inline-flex items-center gap-1.5 text-[13px] text-muted hover:text-ink">
          <CheckIcon size={14} className="text-good" />
          No ads · No paid rankings · <span className="underline underline-offset-2">How we score</span>
        </Link>
      </section>

      {/* shop by category: the four big groups, then quick links to the types that have products */}
      <section id="shop-by-category" aria-label="Shop by category" className="scroll-mt-28 px-5 md:px-10">
        <SectionHead title="Shop by category" />
        <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4 md:gap-4">
          {groups.map(({ g, tint, subs, count, live, faces }) => (
            <Link
              key={g}
              href={`/c/${slugify(g)}`}
              style={{ background: tint }}
              className="group relative flex h-[150px] flex-col overflow-hidden rounded-2xl p-4 transition-shadow hover:shadow-[0_10px_24px_-12px_rgba(17,17,17,.35)] md:h-[190px] md:p-5"
            >
              <span className="font-display text-[22px] font-extrabold leading-none tracking-[-0.02em] md:text-[26px]">{g}</span>
              <span className="mt-1 text-[13px] text-ink/70">{count > 0 ? `${count} products` : 'Coming soon'}</span>
              {faces.length > 0 ? (
                // a small fan of real product photos, one per live type
                <span aria-hidden className="absolute -bottom-2 right-2 flex">
                  {faces.map((p, i) => (
                    <span
                      key={p.id}
                      className="-ml-5 block h-[86px] w-[64px] overflow-hidden rounded-xl bg-white shadow-[0_6px_14px_-8px_rgba(17,17,17,.45)] ring-2 ring-white transition-transform duration-300 group-hover:-translate-y-1 md:h-[110px] md:w-[80px]"
                      style={{ transform: `rotate(${(i - (faces.length - 1) / 2) * 7}deg)` }}
                    >
                      <Thumb p={p} className="h-full w-full" />
                    </span>
                  ))}
                </span>
              ) : (
                <span className="mt-auto line-clamp-2 text-[12px] leading-snug text-ink/55">{subs.slice(0, 4).join(' · ')}</span>
              )}
              {live.length > 0 && <span className="sr-only">Live now: {live.join(', ')}</span>}
            </Link>
          ))}
        </div>
        {liveTypes.length > 0 && (
          <p className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
            <span className="text-muted">Live now:</span>
            {liveTypes.map((c) => (
              <Link key={c} href={`/c/${slugify(c)}`} className="font-semibold underline underline-offset-4 hover:text-brand">
                {c}
              </Link>
            ))}
          </p>
        )}
      </section>

      {/* for you: today's routine (shelf users) or the quiz (new users), then the gaps in the routine */}
      <div className="mt-10 flex flex-col gap-10 empty:hidden">
        <QuizCard />
        <StarterRoutine products={products} />
        <RoutineToday products={products} />
        <FillRoutine products={products} />
        <RecentlyViewed products={products} />
      </div>

      {/* top matches: equal cards, each on a pastel in the product's own color */}
      {top.length > 0 && (
        <section id="top-matches" aria-label="Top matches for you" className="mt-12 scroll-mt-28 px-5 md:px-10">
          <SectionHead
            title="Top matches for you"
            sub={profile.onboarded ? 'Ranked by how well they fit your profile.' : 'Take the quiz to make these personal.'}
            href={profile.onboarded ? undefined : '/onboarding'}
            link={profile.onboarded ? undefined : 'Take the quiz'}
          />
          <div className="mt-4 grid grid-cols-2 gap-x-4 gap-y-7 md:grid-cols-4 md:gap-x-6">
            {top.map(({ p, m }, i) => (
              // Phones show the first four (a long grid buries everything below it); "See all" has the rest.
              <div key={p.id} className={`relative ${i >= 4 ? 'hidden md:block' : ''}`}>
                <SaveButton productId={p.id} name={p.name} className="right-2.5 top-2.5" />
                <Link href={`/p/${p.id}`} className="group flex flex-col gap-2">
                  <div className="relative overflow-hidden rounded-2xl">
                    <Thumb p={p} className="h-[170px] w-full transition-transform duration-300 group-hover:scale-[1.03] md:h-[240px]" />
                    <span className={`absolute left-2.5 top-2.5 rounded-full px-2.5 py-1 text-xs font-bold ${m >= 70 ? 'bg-good text-white' : m >= 50 ? 'bg-white text-ink' : 'bg-white/80 text-muted'}`}>
                      {m}% match
                    </span>
                  </div>
                  <p className="text-[13px] text-muted">
                    {p.brand} · {p.category}
                  </p>
                  <p className="line-clamp-2 font-display text-[17px] font-bold leading-tight">{p.name}</p>
                  <p className="text-sm">
                    {p.prices.length > 0 ? <strong>${lowestPrice(p).price.toFixed(2)}</strong> : <span className="text-muted">Price not checked</span>}
                    {p.videos.length > 0 && <span className="text-muted"> · ▶ {p.videos.length}</span>}
                  </p>
                </Link>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* trending: the dark video band (same as the Videos section on product pages) */}
      {trending.length > 0 && (
        <section id="trending" aria-label="Trending products" className="mt-12 scroll-mt-28 bg-night py-8 pl-5 text-white md:mx-10 md:rounded-2xl md:pl-10">
          <div className="mb-5 pr-5 md:pr-10">
            <SectionHead dark title="Trending on TikTok & YouTube" sub="One video per product, each marked sponsored, not sponsored or not checked." />
          </div>
          <div className="no-scrollbar flex gap-5 overflow-x-auto pr-5 md:pr-10">
            {trending.map(({ p, v }) => (
              <Link key={p.id + v.url} href={`/p/${p.id}#videos`} className="flex w-[280px] shrink-0 flex-col gap-2.5">
                <div className="relative aspect-video overflow-hidden rounded-2xl bg-[#222]">
                  <VideoPoster v={v} />
                  <span className="absolute left-2 top-2">
                    <TrustMark sponsored={v.sponsored} light />
                  </span>
                  <span className="absolute inset-0 flex items-center justify-center">
                    <span className="flex h-12 w-12 items-center justify-center rounded-full bg-white text-ink">
                      <PlayIcon size={18} />
                    </span>
                  </span>
                </div>
                <p className={`text-[11px] font-bold uppercase tracking-[0.1em] ${v.type === 'review' ? 'text-[#C9B8FF]' : 'text-[#9FE0B5]'}`}>
                  {v.type === 'review' ? 'Review' : 'How-to'}
                </p>
                <p className="line-clamp-2 font-display text-[18px] font-bold leading-snug">{v.title}</p>
                <p className="text-xs text-[#BDBDBD]">
                  {v.creator} · {p.brand} {p.name}
                </p>
              </Link>
            ))}
          </div>
        </section>
      )}

      <div className="mt-12 flex flex-col gap-12">
        <SpendLess products={products} />
        <UnderBudget products={products} />
        <AwardWinners products={products} />
        <WorthReading />
      </div>

      {/* the promise, with the detail behind it */}
      <Link href="/how-we-score" className="mx-5 mt-12 flex items-center justify-between gap-4 rounded-2xl bg-mint px-5 py-5 md:mx-10">
        <span className="flex items-start gap-3">
          <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-good text-white">
            <CheckIcon size={14} />
          </span>
          <span>
            <span className="block font-display text-[19px] font-bold">No ads. No paid rankings.</span>
            <span className="mt-0.5 block text-sm text-ink/70">Every product is scored the same way, and brands can’t pay to rank higher. See how we score.</span>
          </span>
        </span>
        <ChevronIcon className="shrink-0 text-ink" />
      </Link>

      <div className="h-16" />
    </div>
  );
}
