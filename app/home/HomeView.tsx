'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useProfile } from '@/components/ProfileProvider';
import { Thumb, TrustMark, VideoPoster } from '@/components/ProductBits';
import { SaveButton } from '@/components/SaveButton';
import { AwardWinners, FillRoutine, QuizCard, RoutineToday, SpendLess, UnderBudget, WorthReading } from '@/components/home/HomeSections';
import { CheckIcon, ChevronIcon, PlayIcon, SearchIcon } from '@/components/Icons';
import { CATEGORY_TREE, slugify } from '@/lib/constants';
import { lowestPrice, matchFor } from '@/lib/scoring';
import type { Product } from '@/lib/types';

export function HomeView({ products }: { products: Product[] }) {
  const { profile } = useProfile();
  const router = useRouter();
  // Which category tab is open: set by hover or keyboard focus, toggled by tap (touch screens).
  const [open, setOpen] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const withData = new Set(products.map((p) => p.category));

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

  return (
    <div className="flex flex-col">
      {/* what the site is about, visible on arrival */}
      <Link href="/how-we-score" className="mx-5 mt-6 flex items-center justify-between gap-3 rounded-2xl bg-mint px-4 py-4 md:mx-10">
        <span className="flex items-center gap-3">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-good text-white">
            <CheckIcon size={15} />
          </span>
          <span>
            <span className="block font-display text-[22px] font-bold">No ads. No paid rankings.</span>
            <span className="block text-sm text-muted">Every product scored the same way · How we score and verify</span>
          </span>
        </span>
        <ChevronIcon className="text-ink" />
      </Link>

      {/* masthead: the question, search, then the category tabs */}
      <section className="px-5 pt-6 md:px-10 md:pt-8">
        <div className="relative overflow-hidden rounded-3xl bg-[linear-gradient(135deg,#FCE4EA_0%,#ECE6FF_55%,#FFE6D5_100%)] px-5 pb-8 pt-8 md:px-10 md:pb-12 md:pt-12">
          <span aria-hidden className="absolute -right-10 -top-10 h-40 w-40 rounded-full bg-white/50 blur-2xl" />
          <p className="relative text-[12px] font-bold uppercase tracking-[0.14em] text-ink/60">Hi {name || 'there'}</p>
          <h1 className="relative mt-4 font-display text-[48px] font-extrabold leading-[0.9] tracking-[-0.045em] md:text-[104px]">
            What are you shopping for?
          </h1>
          <form onSubmit={search} role="search" className="relative mt-8 max-w-xl">
            <label className="flex h-14 items-center gap-3 rounded-full bg-white px-5 text-muted shadow-[0_6px_20px_-8px_rgba(80,40,120,.35)]">
              <SearchIcon />
              <span className="sr-only">Search a product, brand or category</span>
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search a product, brand or category"
                className="min-w-0 flex-1 bg-transparent text-lg text-ink outline-none placeholder:text-muted"
              />
            </label>
          </form>
        </div>

        {/* category tabs: hover a title (or focus it, or tap it on a touch screen) to see its categories */}
        <div className="relative mt-10" onMouseLeave={() => setOpen(null)}>
          <div role="tablist" aria-label="Categories" className="no-scrollbar -mx-5 flex gap-2.5 overflow-x-auto px-5 md:mx-0 md:gap-3 md:px-0">
            {Object.keys(CATEGORY_TREE).map((g) => (
              <button
                key={g}
                type="button"
                role="tab"
                aria-selected={open === g}
                aria-expanded={open === g}
                onMouseEnter={() => setOpen(g)}
                onFocus={() => setOpen(g)}
                onClick={() => setOpen(open === g ? null : g)}
                style={{ background: CATEGORY_TREE[g].tint }}
                className={`shrink-0 rounded-full px-5 py-2.5 font-display text-[19px] font-bold tracking-[-0.01em] text-ink transition-shadow md:text-[22px] ${open === g ? 'ring-2 ring-ink' : 'hover:ring-2 hover:ring-ink/20'}`}
              >
                {g}
              </button>
            ))}
          </div>

          {open && (
            <div className="absolute inset-x-0 top-full z-20 mt-2 rounded-2xl border border-line bg-white p-5 shadow-[0_12px_32px_rgba(17,17,17,0.1)]">
              <p className="mb-2 font-display text-[18px] font-bold">{open}</p>
              <ul className="grid grid-cols-2 gap-x-8">
                {CATEGORY_TREE[open].subs.map((c) => (
                  <li key={c} className="border-b border-line">
                    <Link href={`/c/${slugify(c)}`} className="flex items-center justify-between py-3 text-[16px] font-semibold hover:text-brand">
                      <span>
                        {c}
                        {withData.has(c) && <span className="ml-1.5 text-xs font-bold text-good">● live</span>}
                      </span>
                      <ChevronIcon className="text-ink" />
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </section>

      {/* for returning shelf users: today's routine; for new users: the quiz */}
      <div className="mt-10 flex flex-col gap-6 empty:hidden">
        <QuizCard />
        <RoutineToday products={products} />
      </div>

      {/* top matches: equal cards, each on a pastel in the product's own color */}
      {top.length > 0 && (
        <section aria-label="Top matches for you" className="mt-14 px-5 md:px-10">
          <div className="flex items-baseline justify-between">
            <h2 className="font-display text-[28px] font-bold tracking-[-0.02em]">Top matches for you</h2>
            <Link href={profile.onboarded ? '/c/moisturizer' : '/onboarding'} className="text-sm font-semibold underline underline-offset-4">
              {profile.onboarded ? 'See all' : 'Take the quiz'}
            </Link>
          </div>

          <div className="mt-6 grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-4 md:gap-x-6">
            {top.map(({ p, m }, i) => (
              // Phones show the first four (a long grid buries everything below it); "See all" has the rest.
              <div key={p.id} className={`relative ${i >= 4 ? 'hidden md:block' : ''}`}>
              <SaveButton productId={p.id} name={p.name} className="right-2.5 top-2.5" />
              <Link href={`/p/${p.id}`} className="group flex flex-col gap-2.5">
                <div className="relative overflow-hidden rounded-2xl">
                  <Thumb p={p} className="h-[190px] w-full transition-transform duration-300 group-hover:scale-[1.03] md:h-[240px]" />
                  <span className={`absolute left-2.5 top-2.5 rounded-full px-2.5 py-1 text-xs font-bold ${m >= 70 ? 'bg-good text-white' : m >= 50 ? 'bg-white text-ink' : 'bg-white/80 text-muted'}`}>
                    {m}% match
                  </span>
                </div>
                <p className="text-[13px] text-muted">{p.brand}</p>
                <p className="line-clamp-2 font-display text-[18px] font-bold leading-tight">{p.name}</p>
                <p className="text-sm">
                  <strong>${lowestPrice(p).price.toFixed(2)}</strong>
                  {p.videos.length > 0 && <span className="text-muted"> · ▶ {p.videos.length}</span>}
                </p>
              </Link>
              </div>
            ))}
          </div>
        </section>
      )}

      <div className="mt-14 flex flex-col gap-14 empty:hidden">
        <FillRoutine products={products} />
      </div>

      {/* trending: the dark video band (same as the Videos section on product pages) */}
      {trending.length > 0 && (
        <section aria-label="Trending products" className="mt-14 bg-night py-9 pl-5 text-white md:mx-10 md:rounded-2xl md:pl-10">
          <div className="mb-6 flex items-baseline justify-between pr-5 md:pr-10">
            <div>
              <h2 className="font-display text-[28px] font-bold tracking-[-0.02em]">Trending on TikTok &amp; YouTube</h2>
              <p className="mt-1 text-sm text-[#BDBDBD]">One video per product, each marked sponsored, not sponsored or not checked.</p>
            </div>
            <span className="hidden text-[13px] text-[#A9A9A9] md:inline">Swipe for more</span>
          </div>
          <div className="no-scrollbar flex gap-6 overflow-x-auto pr-5 md:pr-10">
            {trending.map(({ p, v }) => {
              return (
                <Link key={p.id + v.url} href={`/p/${p.id}#videos`} className="flex w-[300px] shrink-0 flex-col gap-3">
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
                  <p className="line-clamp-2 font-display text-[19px] font-bold leading-snug">{v.title}</p>
                  <p className="text-xs text-[#BDBDBD]">
                    {v.creator} · {p.brand} {p.name}
                  </p>
                </Link>
              );
            })}
          </div>
        </section>
      )}

      <div className="mt-14 flex flex-col gap-16">
        <SpendLess products={products} />
        <UnderBudget products={products} />
        <AwardWinners products={products} />
        <WorthReading />
      </div>

      <div className="h-16" />
    </div>
  );
}
