'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useProfile } from '@/components/ProfileProvider';
import { Thumb, TrustMark, ytThumb } from '@/components/ProductBits';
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
  const [lead, ...rest] = top;

  return (
    <div className="flex flex-col">
      {/* what the site is about, visible on arrival */}
      <Link href="/how-we-score" className="mx-5 mt-6 flex items-center justify-between gap-3 border-y border-line py-4 md:mx-10">
        <span className="flex items-center gap-3">
          <span className="flex h-7 w-7 items-center justify-center bg-ink text-white">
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
      <section className="px-5 pt-10 md:px-10 md:pt-14">
        <div>
          <p className="text-[12px] font-bold uppercase tracking-[0.14em] text-muted">Hi {name || 'there'}</p>
          <h1 className="mt-4 font-display text-[54px] font-extrabold leading-[0.9] tracking-[-0.045em] md:text-[128px]">
            What are you shopping for?
          </h1>
          <form onSubmit={search} role="search" className="mt-8 max-w-xl">
            <label className="flex h-14 items-center gap-3 border-b-2 border-ink text-muted">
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
          <div role="tablist" aria-label="Categories" className="no-scrollbar -mx-5 flex gap-6 overflow-x-auto border-b border-line px-5 md:mx-0 md:gap-10 md:px-0">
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
                className={`-mb-px shrink-0 border-b-2 pb-3 font-display text-[22px] font-bold tracking-[-0.02em] md:text-[26px] ${open === g ? 'border-ink text-ink' : 'border-transparent text-muted hover:text-ink'}`}
              >
                {g}
              </button>
            ))}
          </div>

          {open && (
            <div className="absolute inset-x-0 top-full z-20 mt-1 border border-line bg-white p-5 shadow-[0_12px_32px_rgba(17,17,17,0.08)]">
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

      {/* top matches: one large lead product, the rest staggered beside it */}
      {lead && (
        <section aria-label="Top matches for you" className="mt-16 px-5 md:px-10">
          <div className="flex items-baseline justify-between border-b border-ink pb-3">
            <h2 className="font-display text-[28px] font-bold tracking-[-0.02em]">Top matches for you</h2>
            <Link href={profile.onboarded ? '/c/moisturizer' : '/onboarding'} className="text-sm font-semibold underline underline-offset-4">
              {profile.onboarded ? 'See all' : 'Take the quiz'}
            </Link>
          </div>

          <div className="mt-10 grid gap-x-8 gap-y-12 md:grid-cols-12">
            <Link href={`/p/${lead.p.id}`} className="flex flex-col gap-4 md:col-span-7">
              <div className="relative">
                <Thumb p={lead.p} className="h-[380px] w-full rounded-none md:h-[560px]" />
                <span className="absolute left-3 top-3 bg-ink px-2.5 py-1 text-sm font-bold text-white">{lead.m}% match</span>
              </div>
              <p className="text-sm text-muted">{lead.p.brand}</p>
              <p className="font-display text-[34px] font-bold leading-[1.02] tracking-[-0.03em] md:text-[52px]">{lead.p.name}</p>
              <p className="text-[15px]">
                <strong>${lowestPrice(lead.p).price.toFixed(2)}</strong>
                {lead.p.videos.length > 0 && <span className="text-muted"> · ▶ {lead.p.videos.length} videos</span>}
              </p>
            </Link>

            <div className="grid grid-cols-2 gap-x-5 gap-y-12 md:col-span-5 md:mt-40 md:grid-cols-2">
              {rest.slice(0, 4).map(({ p, m }) => (
                <Link key={p.id} href={`/p/${p.id}`} className="flex flex-col gap-3">
                  <div className="relative">
                    <Thumb p={p} className="h-[200px] w-full rounded-none md:h-[230px]" />
                    <span className="absolute left-2 top-2 bg-ink px-2 py-0.5 text-xs font-bold text-white">{m}%</span>
                  </div>
                  <p className="text-[13px] text-muted">{p.brand}</p>
                  <p className="font-display text-[19px] font-bold leading-tight">{p.name}</p>
                  <p className="text-sm">
                    <strong>${lowestPrice(p).price.toFixed(2)}</strong>
                  </p>
                </Link>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* trending: wide video frames, no boxes */}
      {trending.length > 0 && (
        <section aria-label="Trending products" className="mt-20 border-t border-line py-10 pl-5 md:pl-10">
          <div className="mb-6 flex items-baseline justify-between pr-5 md:pr-10">
            <h2 className="font-display text-[28px] font-bold tracking-[-0.02em]">Trending</h2>
            <span className="text-[13px] text-muted">Swipe for more</span>
          </div>
          <div className="no-scrollbar flex gap-6 overflow-x-auto pr-5 md:pr-10">
            {trending.map(({ p, v }) => {
              const img = ytThumb(v);
              return (
                <Link key={p.id + v.url} href={`/p/${p.id}#videos`} className="flex w-[300px] shrink-0 flex-col gap-3">
                  <div className="relative aspect-video overflow-hidden bg-soft">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {img && <img src={img} alt="" className="h-full w-full object-cover" loading="lazy" />}
                    <span className="absolute left-2 top-2">
                      <TrustMark sponsored={v.sponsored} light />
                    </span>
                    <span className="absolute inset-0 flex items-center justify-center">
                      <span className="flex h-12 w-12 items-center justify-center rounded-full bg-white text-ink">
                        <PlayIcon size={18} />
                      </span>
                    </span>
                  </div>
                  <p className={`text-[11px] font-bold uppercase tracking-[0.1em] ${v.type === 'review' ? 'text-brand' : 'text-good'}`}>
                    {v.type === 'review' ? 'Review' : 'How-to'}
                  </p>
                  <p className="line-clamp-2 font-display text-[19px] font-bold leading-snug">{v.title}</p>
                  <p className="text-xs text-muted">
                    {v.creator} · {p.brand} {p.name}
                  </p>
                </Link>
              );
            })}
          </div>
        </section>
      )}

      <div className="h-12" />
    </div>
  );
}
