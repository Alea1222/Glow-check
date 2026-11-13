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
  const [group, setGroup] = useState('Skincare');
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
      <div className="px-4 pt-5">
        <p className="text-[15px] text-muted">Hi {name || 'there'}</p>
        <h1 className="h1 mt-0.5">What are you shopping for?</h1>
        <form onSubmit={search} role="search" className="mt-4">
          <label className="flex h-[50px] items-center gap-2.5 rounded-md border border-[#DADADA] px-3.5 text-muted">
            <SearchIcon />
            <span className="sr-only">Search a product, brand or category</span>
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search a product, brand or category"
              className="min-w-0 flex-1 bg-transparent text-base text-ink outline-none"
            />
          </label>
        </form>
      </div>

      {/* top matches */}
      <section className="py-6 pl-4">
        <div className="mb-3 flex items-baseline justify-between pr-4">
          <h2 className="h2">Top matches for you</h2>
          <Link href={profile.onboarded ? '/c/moisturizer' : '/onboarding'} className="text-sm font-semibold">
            {profile.onboarded ? 'See all' : 'Take the quiz'}
          </Link>
        </div>
        <div className="no-scrollbar flex gap-3 overflow-x-auto pr-4">
          {top.map(({ p, m }) => (
            <Link key={p.id} href={`/p/${p.id}`} className="w-[150px] shrink-0">
              <div className="relative">
                <Thumb p={p} className="h-40 w-full rounded" />
                <span className="absolute left-1.5 top-1.5 rounded-[3px] bg-ink px-1.5 py-0.5 text-xs font-bold text-white">{m}%</span>
              </div>
              <p className="mt-2 text-[13px] text-muted">{p.brand}</p>
              <p className="text-[15px] font-bold leading-tight">{p.name}</p>
              <p className="mt-1 text-sm">
                <strong>${lowestPrice(p).price.toFixed(2)}</strong>
                {p.videos.length > 0 && <span className="text-muted"> · ▶ {p.videos.length}</span>}
              </p>
            </Link>
          ))}
        </div>
      </section>

      {/* trending products — video band */}
      {trending.length > 0 && (
        <section aria-label="Trending products" className="bg-night py-4 pl-4 text-white">
          <div className="mb-3 flex items-baseline justify-between pr-4">
            <h2 className="h2">Trending products</h2>
            <span className="text-[13px] text-[#A9A9A9]">Swipe for more</span>
          </div>
          <div className="no-scrollbar flex gap-3 overflow-x-auto pr-4">
            {trending.map(({ p, v }) => {
              const img = ytThumb(v);
              return (
                <Link key={p.id + v.url} href={`/p/${p.id}#videos`} className="w-[220px] shrink-0">
                  <div className="relative aspect-video overflow-hidden rounded bg-[#2A2A2A]">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {img && <img src={img} alt="" className="h-full w-full object-cover" loading="lazy" />}
                    <span className="absolute left-1.5 top-1.5">
                      <TrustMark sponsored={v.sponsored} light />
                    </span>
                    <span className="absolute inset-0 flex items-center justify-center">
                      <span className="flex h-11 w-11 items-center justify-center rounded-full bg-white/95 text-ink">
                        <PlayIcon size={18} />
                      </span>
                    </span>
                  </div>
                  <p className={`mt-2 text-[11px] font-bold uppercase tracking-[0.06em] ${v.type === 'review' ? 'text-[#C9B8FF]' : 'text-[#9FE0B5]'}`}>
                    {v.type === 'review' ? 'Review' : 'How-to'}
                  </p>
                  <p className="line-clamp-2 text-sm font-bold leading-snug">{v.title}</p>
                  <p className="mt-0.5 text-xs text-[#A9A9A9]">
                    {v.creator} · {p.brand} {p.name}
                  </p>
                </Link>
              );
            })}
          </div>
        </section>
      )}

      {/* categories */}
      <section className="border-b border-line px-4 py-6">
        <h2 className="h2 mb-2.5">Shop by category</h2>
        <div role="tablist" className="mb-1 flex gap-5 border-b border-line">
          {Object.keys(CATEGORY_TREE).map((g) => (
            <button
              key={g}
              type="button"
              role="tab"
              aria-selected={g === group}
              onClick={() => setGroup(g)}
              className={`-mb-px border-b-2 py-2.5 text-[15px] font-semibold ${g === group ? 'border-ink text-ink' : 'border-transparent text-muted'}`}
            >
              {g}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-x-5 md:grid-cols-4">
          {CATEGORY_TREE[group].subs.map((c) => (
            <Link key={c} href={`/c/${slugify(c)}`} className="flex items-center justify-between border-b border-[#F2F2F2] py-3 text-base">
              <span>
                {c}
                {withData.has(c) && <span className="ml-1.5 text-xs font-semibold text-good">● live</span>}
              </span>
              <ChevronIcon className="text-[#B5B5B5]" />
            </Link>
          ))}
        </div>
      </section>

      <Link href="/how-we-score" className="mx-4 my-6 flex items-center justify-between gap-3">
        <span className="flex items-center gap-2.5">
          <span className="flex h-[26px] w-[26px] items-center justify-center rounded bg-brand text-white">
            <CheckIcon size={15} />
          </span>
          <span>
            <span className="block text-base font-bold">No ads. No paid rankings.</span>
            <span className="block text-sm text-muted">How we score and verify</span>
          </span>
        </span>
        <ChevronIcon className="text-muted" />
      </Link>
    </div>
  );
}
