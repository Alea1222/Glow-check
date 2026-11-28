'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { useProfile } from '@/components/ProfileProvider';
import { useSocial } from '@/components/useSocial';
import { ProductCard, Avatar, DemoTag } from '@/components/community/Parts';
import { addToRanking, rankableIn, rankedProducts, removeFromRanking, reorderRanking, validUsername } from '@/lib/social';
import type { Product } from '@/lib/types';

export function MeView({ products }: { products: Product[] }) {
  const { saved, custom } = useProfile();
  const [state, update, ready] = useSocial();
  const [category, setCategory] = useState<string | null>(null);
  const [draftName, setDraftName] = useState<string | null>(null);
  const [draftBio, setDraftBio] = useState<string | null>(null);
  const [nameError, setNameError] = useState('');

  // Everything you've saved, including products you added by hand (they stay on this page only).
  const everything = useMemo(() => [...products, ...custom], [products, custom]);
  const savedProducts = useMemo(() => everything.filter((p) => saved.includes(p.id)), [everything, saved]);
  const categories = useMemo(() => [...new Set(savedProducts.map((p) => p.category))].sort(), [savedProducts]);
  const active = category && categories.includes(category) ? category : categories[0] ?? null;

  const ranked = active ? rankedProducts((state.rankings[active] ?? []).filter((id) => saved.includes(id)), everything) : [];
  const unranked = active ? rankableIn(active, saved, everything).filter((p) => !ranked.some((r) => r.id === p.id)) : [];

  const username = state.me.username;
  const bio = state.me.bio;

  function saveProfile() {
    const name = (draftName ?? username).trim().toLowerCase();
    if (name && !validUsername(name)) {
      setNameError('Use 3–24 letters, numbers or underscores.');
      return;
    }
    setNameError('');
    update((s) => ({ ...s, me: { username: name, bio: (draftBio ?? bio).slice(0, 160) } }));
    setDraftName(null);
    setDraftBio(null);
  }

  return (
    <div className="flex flex-col gap-10 px-5 py-8 md:px-10 md:py-14">
      <nav aria-label="Breadcrumb" className="text-[13px] font-semibold text-muted">
        <Link href="/community" className="underline underline-offset-4">Community</Link> / You
      </nav>

      <header className="flex items-center gap-5">
        <Avatar name={username || 'you'} size="lg" />
        <div className="flex flex-col gap-1">
          <h1 className="font-display text-[40px] font-extrabold leading-none tracking-[-0.03em] md:text-[56px]">Your Community page</h1>
          <p className="flex flex-wrap items-center gap-2 text-[14px] text-muted">
            {username ? `@${username}` : 'No username yet'} · <DemoTag />
          </p>
        </div>
      </header>

      <section aria-label="Your profile" className="flex flex-col gap-4 rounded-3xl border border-[#EADFD2] bg-white p-5">
        <h2 className="font-display text-[22px] font-bold">Your profile</h2>
        <p className="text-[13px] text-muted">Your username and bio are saved in this browser only. Nothing is shared with other people yet.</p>
        {ready && (
          <form
            className="flex flex-col gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              saveProfile();
            }}
          >
            <label className="flex flex-col gap-1.5">
              <span className="text-[13px] font-bold">Username</span>
              <input
                value={draftName ?? username}
                onChange={(e) => setDraftName(e.target.value)}
                placeholder="e.g. your_name"
                maxLength={24}
                aria-invalid={Boolean(nameError)}
                className="h-12 rounded-md border border-[#D9CFDC] px-3.5 text-base"
              />
            </label>
            {nameError && <p role="alert" className="text-[13px] font-semibold text-warn">{nameError}</p>}
            <label className="flex flex-col gap-1.5">
              <span className="text-[13px] font-bold">Bio ({(draftBio ?? bio).length}/160)</span>
              <textarea
                value={draftBio ?? bio}
                onChange={(e) => setDraftBio(e.target.value.slice(0, 160))}
                rows={2}
                className="rounded-md border border-[#D9CFDC] px-3.5 py-2 text-base"
              />
            </label>
            <button type="submit" className="btn-primary self-start">Save profile</button>
          </form>
        )}
      </section>

      <section aria-label="My rankings" className="flex flex-col gap-5">
        <div>
          <h2 className="font-display text-[28px] font-bold tracking-[-0.02em]">My rankings</h2>
          <p className="text-[14px] text-muted">
            Rank the products you’ve saved, one category at a time. Only products on your shelf can be ranked.
          </p>
        </div>

        {categories.length === 0 ? (
          <p className="rounded-2xl bg-[#FBF6EF] px-4 py-4 text-[15px]">
            Save a few products first. They’ll appear here, grouped by category.{' '}
            <Link href="/home" className="font-bold underline underline-offset-4">Explore products</Link>
          </p>
        ) : (
          <>
            <div role="tablist" aria-label="Ranking categories" className="no-scrollbar -mx-5 flex gap-2 overflow-x-auto px-5 md:mx-0 md:px-0">
              {categories.map((c) => {
                const on = c === active;
                return (
                  <button
                    key={c}
                    type="button"
                    role="tab"
                    aria-selected={on}
                    onClick={() => setCategory(c)}
                    className={`shrink-0 rounded-full border px-4 py-2 text-[14px] font-bold ${on ? 'border-ink bg-ink text-white' : 'border-[#D9CFDC] bg-white text-ink'}`}
                  >
                    {c}
                  </button>
                );
              })}
            </div>

            {active && (
              <div className="flex flex-col gap-4">
                <h3 className="text-[16px] font-bold">Best {active.toLowerCase()} first</h3>
                {ranked.length === 0 && <p className="text-[14px] text-muted">Nothing ranked yet. Add a product from the list below.</p>}
                <ol className="flex flex-col gap-2">
                  {ranked.map((p, i) => (
                    <li key={p.id} className="flex flex-wrap items-center gap-3 rounded-2xl border border-[#EADFD2] bg-white p-3">
                      <span className="w-8 text-center font-display text-[22px] font-extrabold">{i + 1}</span>
                      <Link href={`/p/${p.id}`} className="min-w-0 flex-1 text-[15px] font-bold">
                        <span className="block text-[12px] font-semibold text-muted">{p.brand}</span>
                        {p.name}
                      </Link>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          aria-label={`Move ${p.name} up`}
                          disabled={i === 0}
                          onClick={() => update((s) => reorderRanking(s, active, i, -1))}
                          className="h-10 w-10 rounded-full border border-[#D9CFDC] font-bold disabled:opacity-40"
                        >
                          ↑
                        </button>
                        <button
                          type="button"
                          aria-label={`Move ${p.name} down`}
                          disabled={i === ranked.length - 1}
                          onClick={() => update((s) => reorderRanking(s, active, i, 1))}
                          className="h-10 w-10 rounded-full border border-[#D9CFDC] font-bold disabled:opacity-40"
                        >
                          ↓
                        </button>
                        <button
                          type="button"
                          onClick={() => update((s) => removeFromRanking(s, active, p.id))}
                          className="h-10 rounded-full border border-[#D9CFDC] px-3 text-[13px] font-bold"
                        >
                          Remove
                        </button>
                      </div>
                    </li>
                  ))}
                </ol>

                {unranked.length > 0 && (
                  <div className="flex flex-col gap-3">
                    <h3 className="text-[14px] font-bold text-muted">Saved, not ranked yet</h3>
                    <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
                      {unranked.map((p) => (
                        <div key={p.id} className="flex flex-col gap-2">
                          <ProductCard product={p} action={false} />
                          <button
                            type="button"
                            onClick={() => update((s) => addToRanking(s, active, p.id))}
                            className="rounded-full border border-ink px-3 py-2 text-[13px] font-bold"
                          >
                            Add to ranking
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </section>
    </div>
  );
}
