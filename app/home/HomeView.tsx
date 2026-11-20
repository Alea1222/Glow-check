'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useProfile } from '@/components/ProfileProvider';
import { Thumb, TrustMark, VideoPoster } from '@/components/ProductBits';
import { SaveButton } from '@/components/SaveButton';
import { AwardWinners, FillRoutine, QuizCard, RoutineToday, SectionHead, SpendLess, UnderBudget, WorthReading } from '@/components/home/HomeSections';
import { CheckIcon, ChevronIcon, PlayIcon, SearchIcon } from '@/components/Icons';
import { CATEGORY_TREE, slugify } from '@/lib/constants';
import { lowestPrice, matchFor } from '@/lib/scoring';
import type { Product } from '@/lib/types';

export function HomeView({ products }: { products: Product[] }) {
  const { profile } = useProfile();
  const router = useRouter();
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

  // Categories that have products, most products first, each shown with one of its products.
  const shopTiles = useMemo(() => {
    const by = new Map<string, Product[]>();
    for (const p of products) by.set(p.category, [...(by.get(p.category) ?? []), p]);
    return [...by.entries()]
      .sort((a, b) => b[1].length - a[1].length)
      .map(([category, ps]) => ({ category, count: ps.length, face: ps.find((p) => p.imageUrl) ?? ps[0] }));
  }, [products]);
  const [allOpen, setAllOpen] = useState(false);

  return (
    <div className="flex flex-col">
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

      {/* shop by category: picture tiles for the categories that have products */}
      <section aria-label="Shop by category" className="px-5 md:px-10">
        <SectionHead title="Shop by category" />
        <div className="no-scrollbar -mx-5 mt-4 flex gap-3 overflow-x-auto px-5 pb-1 md:-mx-10 md:px-10">
          {shopTiles.map((t) => (
            <Link key={t.category} href={`/c/${slugify(t.category)}`} className="group w-[124px] shrink-0 md:w-[150px]">
              <div className="overflow-hidden rounded-2xl">
                <Thumb p={t.face} className="h-[104px] w-full transition-transform duration-300 group-hover:scale-[1.04] md:h-[124px]" />
              </div>
              <p className="mt-2 font-display text-[16px] font-bold leading-tight">{t.category}</p>
              <p className="text-xs text-muted">{t.count} products</p>
            </Link>
          ))}
          <button
            type="button"
            aria-expanded={allOpen}
            onClick={() => setAllOpen(!allOpen)}
            className="flex h-[104px] w-[124px] shrink-0 flex-col items-center justify-center gap-1 rounded-2xl border border-dashed border-taupe text-sm font-bold md:h-[124px] md:w-[150px]"
          >
            All categories
            <ChevronIcon className={`transition-transform ${allOpen ? '-rotate-90' : 'rotate-90'}`} />
          </button>
        </div>
        {allOpen && (
          <div className="mt-4 grid gap-5 rounded-2xl border border-line p-4 sm:grid-cols-2 md:grid-cols-4">
            {Object.keys(CATEGORY_TREE).map((g) => (
              <div key={g}>
                <p className="mb-1 font-display text-[17px] font-bold">{g}</p>
                <ul>
                  {CATEGORY_TREE[g].subs.map((c) => (
                    <li key={c}>
                      <Link href={`/c/${slugify(c)}`} className="flex items-center justify-between py-1.5 text-[15px] hover:text-brand">
                        <span className={withData.has(c) ? 'font-semibold' : 'text-muted'}>{c}</span>
                        {withData.has(c) && <span className="text-xs font-bold text-good">live</span>}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* for you: today's routine (shelf users) or the quiz (new users), then the gaps in the routine */}
      <div className="mt-10 flex flex-col gap-10 empty:hidden">
        <QuizCard />
        <RoutineToday products={products} />
        <FillRoutine products={products} />
      </div>

      {/* top matches: equal cards, each on a pastel in the product's own color */}
      {top.length > 0 && (
        <section aria-label="Top matches for you" className="mt-12 px-5 md:px-10">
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
                    <strong>${lowestPrice(p).price.toFixed(2)}</strong>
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
        <section aria-label="Trending products" className="mt-12 bg-night py-8 pl-5 text-white md:mx-10 md:rounded-2xl md:pl-10">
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
