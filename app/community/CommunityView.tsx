'use client';

// Community (demo). Discover, Following and People. Sample people, collections and activity are
// fictional and labelled as demo. Follows and search are kept in this browser only (lib/social.ts).

import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useSocial } from '@/components/useSocial';
import { canSeeContent, followStatus, rankedProducts, requestFollow, searchProfiles, unfollow, type SampleProfile, type SocialState } from '@/lib/social';
import type { Product } from '@/lib/types';
import { ProductArt, Avatar, DemoTag, FollowButton, Moodboard, ProductCard, RankRow } from '@/components/community/Parts';
import { SAMPLE_FEED, SAMPLE_PROFILES, feedPool, rotated, type FeedItem } from './sampleData';

const POOL = feedPool();

/** Posts that load as you scroll. Each batch appears as the end of the list nears the bottom of the window. */
function EndlessFeed({ items, products, byUser }: { items: FeedItem[]; products: Product[]; byUser: Map<string, SampleProfile> }) {
  const [count, setCount] = useState(6);
  const sentinel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // When the end of the list is within a screen of the bottom of the window, add the next batch.
    const onScroll = () => {
      const el = sentinel.current;
      if (el && el.getBoundingClientRect().top < window.innerHeight + 600) setCount((c) => c + 6);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);
  const visible = items.length === 0 ? [] : Array.from({ length: count }, (_, i) => rotated(items[i % items.length], Math.floor(i / items.length)));
  return (
    <div className="flex flex-col">
      <div className="divide-y divide-line">
        {visible.map((item, i) => (
          <FeedCard key={`${i}-${item.username}-${item.productId}`} item={item} products={products} profile={byUser.get(item.username)} />
        ))}
      </div>
      <div ref={sentinel} className="py-8 text-center text-[13px] font-semibold text-muted">Loading more demo activity…</div>
    </div>
  );
}

const SECTIONS = [
  { key: 'discover', label: 'Discover' },
  { key: 'following', label: 'Following' },
  { key: 'people', label: 'People' },
] as const;
type Section = (typeof SECTIONS)[number]['key'];

const PEOPLE_FILTERS = [
  { key: 'all', label: 'Everyone' },
  { key: 'friend', label: 'Friends' },
  { key: 'creator', label: 'Creators' },
] as const;
type PeopleFilter = (typeof PEOPLE_FILTERS)[number]['key'];

function useFollow(update: (f: (s: SocialState) => SocialState) => void) {
  return (profile: SampleProfile) => update((s) => (followStatus(s, profile) === 'none' ? requestFollow(s, profile) : unfollow(s, profile)));
}

/** A person as a compact card: their taste first (three favourite products), then who they are, then follow. */
function PersonCard({ profile, state, onFollow, products }: { profile: SampleProfile; state: SocialState; onFollow: (p: SampleProfile) => void; products: Product[] }) {
  const status = followStatus(state, profile);
  const picks = rankedProducts(profile.favourites, products).slice(0, 3);
  return (
    <article className="flex items-center gap-4 rounded-[20px] bg-soft p-4 transition-colors duration-200 hover:bg-line/60">
      <Link href={`/community/${profile.username}`} aria-label={`View ${profile.displayName}`} className="shrink-0">
        <Avatar name={profile.username} size="md" />
      </Link>
      <div className="min-w-0 flex-1">
        <Link href={`/community/${profile.username}`} className="block truncate font-display text-[16px] font-bold leading-tight hover:underline">
          {profile.displayName}
        </Link>
        <p className="truncate text-[12px] font-semibold text-muted">
          {profile.kind === 'creator' ? 'Creator' : 'Friend'} · {profile.skin} skin{profile.isPrivate ? ' · Private' : ''}
        </p>
        <div className="mt-2 flex -space-x-2">
          {picks.map((p) => (
            <span key={p.id} className="h-9 w-9 overflow-hidden rounded-full border-2 border-soft bg-white">
              <ProductArt size="sm" p={p} className="h-full w-full" />
            </span>
          ))}
        </div>
      </div>
      <button
        type="button"
        onClick={() => onFollow(profile)}
        aria-label={`${status === 'following' ? 'Following' : status === 'requested' ? 'Requested' : profile.isPrivate ? 'Request' : 'Follow'}: ${profile.displayName}`}
        className={`h-9 shrink-0 rounded-full px-4 text-[13px] font-bold transition-colors duration-200 ${status === 'following' ? 'bg-ink text-white' : status === 'requested' ? 'bg-white text-ink' : 'bg-white text-ink hover:bg-ink hover:text-white'}`}
      >
        {status === 'following' ? 'Following' : status === 'requested' ? 'Requested' : profile.isPrivate ? 'Request' : 'Follow'}
      </button>
    </article>
  );
}

/** One piece of demo activity, shown as a visual card: the products lead, the words come second. */
function FeedCard({ item, products, profile }: { item: FeedItem; products: Product[]; profile: SampleProfile | undefined }) {
  const picks = rankedProducts(item.productIds, products).slice(0, 4);
  const who = profile?.displayName ?? item.username;
  if (item.kind === 'collection') {
    return (
      <article className="flex flex-col gap-4 py-6">
        <FeedHeader who={who} username={item.username} text={item.text} profile={profile} />
        <div className="flex flex-col gap-3 md:max-w-md">
          <p className="font-display text-[20px] font-extrabold leading-tight tracking-[-0.02em]">{item.title ?? profile?.collections[0]?.title ?? 'Collection'}</p>
          <Moodboard products={picks} title="" note="" href={`/community/${item.username}`} caption="none" />
        </div>
      </article>
    );
  }
  if (item.kind === 'ranking') {
    const lead = picks[0];
    return (
      <article className="flex flex-col gap-4 py-6">
        <FeedHeader who={who} username={item.username} text={item.text} profile={profile} />
        <div className="grid min-w-0 grid-cols-[88px_minmax(0,1fr)] items-start gap-4 md:grid-cols-[120px_minmax(0,1fr)]">
          {lead && (
            <Link href={`/p/${lead.id}`} className="block overflow-hidden rounded-[14px] bg-soft">
              <ProductArt size="md" p={lead} className="aspect-[4/5] w-full transition-transform duration-500 hover:scale-[1.02]" />
            </Link>
          )}
          <ol className="flex min-w-0 flex-col divide-y divide-line">
            {picks.slice(0, 3).map((p, i) => (
              <RankRow key={p.id} index={i} product={p} inFeed />
            ))}
          </ol>
        </div>
        <Link href={`/community/${item.username}`} className="text-[13px] font-bold underline underline-offset-4">
          See {who.split(' ')[0]}’s full ranking
        </Link>
      </article>
    );
  }
  // shelf moment: the person's favourites, as a small row, so they stay the focus
  const favs = rankedProducts(profile?.favourites ?? item.productIds, products).slice(0, 3);
  return (
    <article className="flex flex-col gap-4 py-6">
      <FeedHeader who={who} username={item.username} text={item.text} profile={profile} />
      <ul className="no-scrollbar -mx-5 flex gap-3 overflow-x-auto px-5 md:mx-0 md:px-0">
        {favs.map((p) => (
          <li key={p.id} className="w-[112px] shrink-0 md:w-[128px]">
            <Link href={`/p/${p.id}`} className="block overflow-hidden rounded-[14px] bg-soft">
              <ProductArt size="md" p={p} className="aspect-[4/5] w-full transition-transform duration-500 hover:scale-[1.03]" />
            </Link>
            <p className="mt-2 line-clamp-2 text-[12px] font-bold leading-snug">{p.name}</p>
          </li>
        ))}
      </ul>
    </article>
  );
}

function FeedHeader({ who, username, text, profile }: { who: string; username: string; text: string; profile: SampleProfile | undefined }) {
  return (
    <div className="flex items-center gap-4">
      <Link href={`/community/${username}`} aria-label={`View ${who}`} className="shrink-0">
        <Avatar name={username} size="md" />
      </Link>
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-2 font-display text-[19px] font-bold leading-tight">
          <Link href={`/community/${username}`} className="hover:underline">{who}</Link>
          <DemoTag />
        </p>
        <p className="mt-0.5 text-[12.5px] font-semibold text-muted">
          {profile ? `${profile.kind === 'creator' ? 'Creator' : 'Friend'} · ${profile.skin} skin` : ''}
        </p>
        <p className="mt-1 text-[14px] text-ink/80">{text}</p>
      </div>
    </div>
  );
}

/** A small section label: kicker above a title. The kicker says what the section is. */
function SectionLabel({ kicker, title }: { kicker: string; title: string }) {
  return (
    <div>
      <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-muted">{kicker}</p>
      <h2 className="font-display text-[24px] font-extrabold leading-tight tracking-[-0.02em] md:text-[28px]">{title}</h2>
    </div>
  );
}

export function CommunityView({ products }: { products: Product[] }) {
  const [state, update, ready] = useSocial();
  const [section, setSection] = useState<Section>('discover');
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<PeopleFilter>('all');
  const onFollow = useFollow(update);

  const featured = [
    { profile: SAMPLE_PROFILES.find((p) => p.username === 'jasmine_lee')!, collection: SAMPLE_PROFILES.find((p) => p.username === 'jasmine_lee')!.collections[0] },
    { profile: SAMPLE_PROFILES.find((p) => p.username === 'sofia_rivera')!, collection: SAMPLE_PROFILES.find((p) => p.username === 'sofia_rivera')!.collections[0] },
  ];
  // Demo trends: how many visible demo people (you follow first) have each product on a shelf or a ranking.
  const demoTrends = useMemo(() => {
    const visible = SAMPLE_PROFILES.filter((p) => canSeeContent(state, p));
    // People you follow first. If none of them is in the demo, use everyone visible.
    const followed = visible.filter((p) => state.follows.includes(p.username));
    const pool = followed.length ? followed : visible;
    const count = new Map<string, number>();
    for (const p of pool) for (const id of new Set([...p.favourites, ...p.rankings.flatMap((r) => r.productIds)])) count.set(id, (count.get(id) ?? 0) + 1);
    return [...count.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([id, n]) => ({ product: products.find((x) => x.id === id), n }))
      .filter((x): x is { product: Product; n: number } => Boolean(x.product))
      .slice(0, 6);
  }, [state, products]);
  // Top-ranked: each visible person's first ranking, people you follow first.
  const topRanked = useMemo(() => {
    return [...SAMPLE_PROFILES]
      .filter((p) => canSeeContent(state, p) && p.rankings.length > 0)
      .sort((a, b) => Number(state.follows.includes(b.username)) - Number(state.follows.includes(a.username)))
      .slice(0, 3)
      .map((p) => ({ profile: p, ranking: p.rankings[0], picks: rankedProducts(p.rankings[0].productIds, products).slice(0, 3) }))
      .filter((x) => x.picks.length > 0);
  }, [state, products]);
  const byUser = useMemo(() => new Map(SAMPLE_PROFILES.map((p) => [p.username, p])), []);
  const creators = SAMPLE_PROFILES.filter((p) => p.kind === 'creator');
  const followingAny = state.follows.length > 0;
  const followingFeed = POOL.filter((f) => state.follows.includes(f.username));
  // Photos first: the catalogue products with a real image lead the discovery grid.
  const discover = useMemo(() => [...products].sort((a, b) => Number(Boolean(b.imageUrl)) - Number(Boolean(a.imageUrl))).slice(0, 8), [products]);
  const people = searchProfiles(SAMPLE_PROFILES, query, filter === 'all' ? undefined : filter === 'creator' ? 'creator' : 'friend');

  return (
    <div className="flex flex-col gap-8 px-5 py-6 md:px-10 md:py-10">
      <header className="flex flex-col gap-6">
        <div className="flex flex-col gap-2">
          <p className="text-[12px] font-bold uppercase tracking-[0.16em] text-muted">Beauty, shared</p>
          <h1 className="font-display text-[40px] font-extrabold leading-[0.95] tracking-[-0.04em] md:text-[60px]">Community</h1>
        </div>
        <div role="tablist" aria-label="Community sections" className="flex w-full gap-1 rounded-full bg-soft p-1 md:w-auto md:self-start">
          {SECTIONS.map((s) => {
            const on = section === s.key;
            return (
              <button
                key={s.key}
                type="button"
                role="tab"
                aria-selected={on}
                onClick={() => setSection(s.key)}
                className={`flex-1 rounded-full px-5 py-2.5 text-[14px] font-bold transition-colors duration-200 md:flex-none ${on ? 'bg-white text-ink shadow-sm' : 'text-muted hover:text-ink'}`}
              >
                {s.label}
              </button>
            );
          })}
        </div>
        <p className="flex flex-wrap items-center gap-x-4 gap-y-2 text-[13px] text-muted">
          <DemoTag /> Friends and creators here are fictional. Follows and rankings stay in this browser.
          <span className="flex gap-3 font-semibold text-ink">
            <Link href="/community/me" className="underline underline-offset-4">Your page</Link>
            <Link href="/saved" className="underline underline-offset-4">Shelf</Link>
            <Link href="/routine" className="underline underline-offset-4">Routine</Link>
          </span>
        </p>
      </header>

      {section === 'discover' && (
        <>
          <section aria-label="People to discover" className="flex flex-col gap-4">
            <div className="flex items-baseline justify-between">
              <h2 className="font-display text-[22px] font-extrabold tracking-[-0.02em] md:text-[24px]">People to discover</h2>
              <span className="text-[12px] font-semibold text-muted">Demo profiles · fictional</span>
            </div>
            <div className="no-scrollbar -mx-5 flex gap-5 overflow-x-auto px-5 pb-1 md:mx-0 md:gap-7 md:px-0">
              {SAMPLE_PROFILES.map((p) => (
                <Link key={p.username} href={`/community/${p.username}`} className="flex w-[84px] shrink-0 flex-col items-center gap-2 text-center md:w-[96px]">
                  <span className={`rounded-full p-[3px] ${state.follows.includes(p.username) ? 'bg-ink' : 'bg-brand-tint'}`}>
                    <Avatar name={p.username} size="lg" />
                  </span>
                  <span className="w-full truncate text-[13px] font-bold">{p.displayName.split(' ')[0]}</span>
                  <span className="w-full truncate text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">{p.kind === 'creator' ? 'Creator' : p.skin}</span>
                </Link>
              ))}
            </div>
          </section>

          <section aria-label="Featured collections" className="-mx-5 bg-ink px-5 py-10 text-white md:-mx-10 md:px-10">
            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-white/60">Featured collections</p>
            <div className="mt-6 grid gap-10 md:grid-cols-2 md:gap-12">
              {featured.map(({ profile, collection }) => {
                const picks = rankedProducts(collection.productIds, products).slice(0, 3);
                return (
                  <Link key={collection.title} href={`/community/${profile.username}`} className="group flex flex-col gap-4">
                    <div className="grid h-[200px] grid-cols-3 grid-rows-2 gap-2 md:h-[240px]">
                      {picks[0] && (
                        <div className="col-span-2 row-span-2 overflow-hidden rounded-[20px]">
                          <ProductArt size="lg" p={picks[0]} className="h-full w-full transition-transform duration-500 group-hover:scale-[1.02]" />
                        </div>
                      )}
                      {picks.slice(1, 3).map((p) => (
                        <div key={p.id} className="overflow-hidden rounded-[16px]">
                          <ProductArt size="sm" p={p} className="h-full w-full" />
                        </div>
                      ))}
                    </div>
                    <div className="flex items-end justify-between gap-4">
                      <div>
                        <h3 className="font-display text-[26px] font-extrabold leading-[1.05] tracking-[-0.02em] md:text-[30px]">{collection.title}</h3>
                        <p className="mt-1 flex items-center gap-2 text-[13px] text-white/70">
                          by {profile.displayName} <DemoTag />
                        </p>
                      </div>
                      <span className="shrink-0 text-[13px] font-bold underline underline-offset-4">View</span>
                    </div>
                  </Link>
                );
              })}
            </div>
          </section>

          {demoTrends.length > 0 && (
            <section aria-label="Trending in your circle" className="flex flex-col gap-4">
              <div className="flex items-baseline justify-between gap-4">
                <h2 className="font-display text-[22px] font-extrabold tracking-[-0.02em] md:text-[24px]">Trending in your circle</h2>
                <DemoTag />
              </div>
              <ul className="no-scrollbar -mx-5 flex gap-4 overflow-x-auto px-5 pb-1 md:mx-0 md:px-0">
                {demoTrends.map(({ product, n }) => (
                  <li key={product.id} className="w-[120px] shrink-0 md:w-[148px]">
                    <Link href={`/p/${product.id}`} className="block overflow-hidden rounded-[16px] bg-soft">
                      <ProductArt size="md" p={product} className="aspect-square w-full transition-transform duration-500 hover:scale-[1.03]" />
                    </Link>
                    <p className="mt-2 truncate text-[11px] font-bold uppercase tracking-[0.08em] text-muted">{product.brand}</p>
                    <p className="truncate text-[13px] font-bold">{product.name}</p>
                    <p className="text-[12px] text-muted">{n} demo {n === 1 ? 'person' : 'people'}</p>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {topRanked.length > 0 && (
            <section aria-label="Top-ranked by friends" className="-mx-5 bg-soft px-5 py-8 md:-mx-10 md:px-10">
              <div className="flex items-baseline justify-between gap-4">
                <h2 className="font-display text-[22px] font-extrabold tracking-[-0.02em] md:text-[24px]">Top-ranked by friends</h2>
                <DemoTag />
              </div>
              <div className="mt-5 grid gap-4 md:grid-cols-3">
                {topRanked.map(({ profile, ranking, picks }) => (
                  <article key={profile.username} className="flex flex-col gap-4 rounded-[20px] bg-white p-4">
                    <div className="flex items-center gap-3">
                      <Avatar name={profile.username} size="sm" />
                      <div className="min-w-0">
                        <p className="truncate font-display text-[16px] font-bold leading-tight">{profile.displayName}</p>
                        <p className="truncate text-[12px] font-semibold text-muted">Top {ranking.category.toLowerCase()}s</p>
                      </div>
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      {picks.map((p) => (
                        <Link key={p.id} href={`/p/${p.id}`} className="block overflow-hidden rounded-[12px]">
                          <ProductArt size="sm" p={p} className="aspect-square w-full" />
                        </Link>
                      ))}
                    </div>
                    <Link href={`/community/${profile.username}`} className="text-[13px] font-bold underline underline-offset-4">
                      See full ranking
                    </Link>
                  </article>
                ))}
              </div>
            </section>
          )}

          <section aria-label="From your circle" className="flex flex-col gap-4">
            <div className="flex items-baseline justify-between">
              <h2 className="font-display text-[22px] font-extrabold tracking-[-0.02em] md:text-[24px]">From your circle</h2>
              <button type="button" onClick={() => setSection('following')} className="text-[13px] font-bold underline underline-offset-4">
                See all activity
              </button>
            </div>
            <div className="divide-y divide-line">
              {POOL.slice(0, 3).map((item, i) => (
                <FeedCard key={`${i}-${item.username}-${item.productId}`} item={item} products={products} profile={byUser.get(item.username)} />
              ))}
            </div>
          </section>
        </>
      )}

      {section === 'following' && (
        <>
          {!ready ? null : followingAny ? (
            <section aria-label="Following activity" className="flex flex-col">
              {followingFeed.length === 0 && <p className="text-muted">The people you follow haven’t posted demo activity yet.</p>}
              <EndlessFeed items={followingFeed} products={products} byUser={byUser} />
            </section>
          ) : (
            <section aria-label="Suggestions" className="flex flex-col gap-5 rounded-[28px] bg-soft p-6 md:p-10">
              <div>
                <h2 className="font-display text-[28px] font-extrabold tracking-[-0.02em]">Follow people to see them here</h2>
                <p className="mt-1 text-[15px] text-muted">Your Following feed shows what the people you follow rank, collect and save. Start with a few demo profiles.</p>
              </div>
              <div className="grid gap-5 md:grid-cols-2">
                {SAMPLE_PROFILES.slice(0, 4).map((p) => (
                  <PersonCard key={p.username} profile={p} state={state} onFollow={onFollow} products={products} />
                ))}
              </div>
            </section>
          )}
        </>
      )}

      {section === 'people' && (
        <>
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <label className="flex h-12 w-full items-center gap-3 rounded-full bg-soft px-5 md:max-w-md">
              <span className="sr-only">Search people</span>
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search by name, username or skin type"
                className="min-w-0 flex-1 bg-transparent text-[16px] outline-none placeholder:text-muted"
              />
            </label>
            <div role="radiogroup" aria-label="Filter people" className="flex gap-2">
              {PEOPLE_FILTERS.map((f) => {
                const on = filter === f.key;
                return (
                  <button
                    key={f.key}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    onClick={() => setFilter(f.key)}
                    className={`rounded-full px-4 py-2 text-[14px] font-bold transition-colors duration-200 ${on ? 'bg-ink text-white' : 'bg-soft text-ink hover:bg-line'}`}
                  >
                    {f.label}
                  </button>
                );
              })}
            </div>
          </div>
          {people.length === 0 && <p className="text-muted">No demo people match “{query}”.</p>}
          <section aria-label="People" className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
            {people.map((p) => (
              <PersonCard key={p.username} profile={p} state={state} onFollow={onFollow} products={products} />
            ))}
          </section>
        </>
      )}
    </div>
  );
}
