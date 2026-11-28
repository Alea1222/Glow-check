'use client';

import Link from 'next/link';
import { useSocial } from '@/components/useSocial';
import { ProductArt, Avatar, DemoTag, DisclosureChip, FollowButton, Moodboard, ProductCard, RankRow, SaveToShelfButton } from '@/components/community/Parts';
import { acceptRequest, canSeeContent, followStatus, missingIds, rankedProducts, requestFollow, unfollow, type SampleProfile } from '@/lib/social';
import type { Product } from '@/lib/types';

export function ProfileView({ profile, products }: { profile: SampleProfile; products: Product[] }) {
  const [state, update, ready] = useSocial();
  const status = followStatus(state, profile);
  const visible = canSeeContent(state, profile);
  const favourites = rankedProducts(profile.favourites, products);
  const topFour = favourites.slice(0, 4);
  const missing = missingIds(profile, products);
  const onFollow = () => update((s) => (followStatus(s, profile) === 'none' ? requestFollow(s, profile) : unfollow(s, profile)));
  const isCreator = profile.kind === 'creator';

  return (
    <div className="flex flex-col gap-14 pb-10">
      {/* Hero: a soft tint band, the person, and what they're about */}
      <section className="rounded-b-[36px] bg-brand-tint/50 px-5 pb-10 pt-8 md:px-10 md:pb-14 md:pt-12">
        <nav aria-label="Breadcrumb" className="text-[13px] font-semibold text-muted">
          <Link href="/community" className="underline underline-offset-4">Community</Link> / {profile.displayName}
        </nav>
        <div className="mt-8 flex flex-col gap-6 md:flex-row md:items-end md:gap-10">
          <Avatar name={profile.username} size="xl" />
          <div className="flex min-w-0 flex-1 flex-col gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {isCreator && <span className="rounded-full bg-ink px-3 py-1 text-[11.5px] font-bold uppercase tracking-[0.1em] text-white">Creator</span>}
              <DemoTag />
            </div>
            <h1 className="font-display text-[46px] font-extrabold leading-[0.95] tracking-[-0.04em] md:text-[72px]">{profile.displayName}</h1>
            <p className="text-[14px] font-semibold text-muted">
              @{profile.username} · {profile.skin} skin{profile.isPrivate ? ' · Private profile' : ''}
            </p>
            <p className="max-w-xl text-[17px] leading-relaxed text-ink/85">{profile.bio}</p>
            {isCreator && profile.disclosure && (
              <div className="pt-1">
                <DisclosureChip value={profile.disclosure} />
              </div>
            )}
            {ready && (
              <div className="flex flex-wrap items-center gap-3 pt-2">
                <FollowButton status={status} isPrivate={profile.isPrivate} onToggle={onFollow} name={profile.displayName} size="lg" />
                {status === 'requested' && (
                  <button type="button" onClick={() => update((s) => acceptRequest(s, profile))} className="text-[13px] font-bold text-muted underline underline-offset-4">
                    Demo: simulate the owner accepting
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </section>

      {!visible && (
        <section aria-label="Private profile" className="flex flex-col gap-2 rounded-[28px] bg-soft p-8">
          <h2 className="font-display text-[26px] font-bold">This profile is private</h2>
          <p className="text-[15px] text-muted">
            {status === 'requested' ? 'Your request is waiting for approval.' : 'Request to follow to see the shelf, rankings and collections.'}
          </p>
        </section>
      )}

      {visible && (
        <>
          {topFour.length > 0 && (
            <section aria-label="Top 4 holy grails" className="flex flex-col gap-6">
              <div>
                <p className="text-[12px] font-bold uppercase tracking-[0.16em] text-muted">The short list</p>
                <h2 className="font-display text-[34px] font-extrabold leading-tight tracking-[-0.03em]">Top 4 holy grails</h2>
              </div>
              <div className="grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-4">
                {topFour.map((p) => (
                  <ProductCard key={p.id} product={p} />
                ))}
              </div>
            </section>
          )}

          {favourites.length > topFour.length && (
            <section aria-label="Shelf preview" className="flex flex-col gap-5">
              <h2 className="font-display text-[26px] font-extrabold tracking-[-0.02em]">On the shelf</h2>
              <div className="no-scrollbar -mx-5 flex gap-4 overflow-x-auto px-5 pb-2 md:mx-0 md:px-0">
                {favourites.slice(4).map((p) => (
                  <div key={p.id} className="w-[160px] shrink-0 md:w-[200px]">
                    <ProductCard product={p} />
                  </div>
                ))}
              </div>
            </section>
          )}

          {profile.rankings.filter((r) => rankedProducts(r.productIds, products).length > 0).length > 0 && (
            <section aria-label="Ranked lists" className="grid gap-12 md:grid-cols-2">
              {profile.rankings
                .filter((r) => rankedProducts(r.productIds, products).length > 0)
                .map((r) => (
                  <div key={r.category} className="flex flex-col gap-3">
                    <div>
                      <p className="text-[12px] font-bold uppercase tracking-[0.16em] text-muted">Ranked</p>
                      <h2 className="font-display text-[26px] font-extrabold tracking-[-0.02em]">Best {r.category.toLowerCase()}</h2>
                      <p className="mt-1 text-[12.5px] text-muted">
                        <DemoTag /> <span className="ml-1">A demo ranking, not a review.</span>
                      </p>
                    </div>
                    <ol>
                      {rankedProducts(r.productIds, products).map((p, i) => (
                        <RankRow key={p.id} index={i} product={p} />
                      ))}
                    </ol>
                  </div>
                ))}
            </section>
          )}

          {profile.collections.length > 0 && (
            <section aria-label="Collections" className="flex flex-col gap-6">
              <h2 className="font-display text-[26px] font-extrabold tracking-[-0.02em]">Collections</h2>
              <div className="grid gap-10 md:grid-cols-2">
                {profile.collections.map((c) => (
                  <Moodboard key={c.title} products={rankedProducts(c.productIds, products)} title={c.title} note={c.note} />
                ))}
              </div>
            </section>
          )}

          {profile.recommendations && profile.recommendations.length > 0 && (
            <section aria-label="Recommendations" className="flex flex-col gap-8">
              <div>
                <p className="text-[12px] font-bold uppercase tracking-[0.16em] text-muted">From {profile.displayName}</p>
                <h2 className="font-display text-[26px] font-extrabold tracking-[-0.02em]">Recommendations</h2>
                <p className="mt-1 text-[13px] text-muted">
                  <DemoTag /> <span className="ml-1">Fictional. Not endorsements of any real product.</span>
                </p>
              </div>
              {profile.recommendations.map((rec) => {
                const p = products.find((x) => x.id === rec.productId);
                if (!p) return null;
                return (
                  <article key={rec.productId} className="grid gap-5 md:grid-cols-[280px_1fr] md:items-center md:gap-10">
                    <Link href={`/p/${p.id}`} className="block overflow-hidden rounded-[24px] bg-soft">
                      <ProductArt size="lg" p={p} className="aspect-[4/5] w-full" />
                    </Link>
                    <div className="flex flex-col gap-4">
                      <DisclosureChip value={rec.disclosure} />
                      <blockquote className="font-display text-[24px] font-bold leading-snug tracking-[-0.01em] md:text-[28px]">“{rec.note}”</blockquote>
                      <p className="text-[14px] text-muted">
                        <span className="font-bold text-ink">{p.brand}</span> · {p.name}
                      </p>
                      <div>
                        <SaveToShelfButton productId={p.id} name={p.name} />
                      </div>
                    </div>
                  </article>
                );
              })}
            </section>
          )}
        </>
      )}

      {missing.length > 0 && (
        <p role="note" className="text-[13px] text-muted">
          {missing.length} demo {missing.length === 1 ? 'item is' : 'items are'} not in the live catalogue yet, so {missing.length === 1 ? 'it is' : 'they are'} left out here.
        </p>
      )}

      <p className="text-[13px] text-muted">
        Demo only. Saving adds the product to your own shelf as Wishlist. <Link href="/saved" className="underline underline-offset-4">Open your Shelf</Link> ·{' '}
        <Link href="/routine" className="underline underline-offset-4">Open your Routine</Link>
      </p>
    </div>
  );
}
