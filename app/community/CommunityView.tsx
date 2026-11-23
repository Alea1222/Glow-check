'use client';

// Community: friends and creators. Private by default: nothing is shared until you choose to share it.
// Everything here uses SAMPLE DATA (see sampleData.ts). Likes and follows only change the screen;
// nothing is saved yet. Product photos come from the Glow Check catalogue where we have them.

import Link from 'next/link';
import { useState } from 'react';
import { Thumb } from '@/components/ProductBits';
import type { Product } from '@/lib/types';
import { DISCLOSURE_LABEL, SAMPLE_CREATORS, SAMPLE_FEED, SAMPLE_FRIENDS, type SampleCreator, type SamplePerson } from './sampleData';

const TABS = [
  { key: 'feed', label: 'Feed' },
  { key: 'friends', label: 'Friends' },
  { key: 'creators', label: 'Creators' },
] as const;
type Tab = (typeof TABS)[number]['key'];

const initials = (name: string) => name.replace(/^sample_/, '').replace(/[^a-zA-Z]/g, ' ').trim().split(' ').map((w) => w[0]).slice(0, 2).join('').toUpperCase();

/** Finds the catalogue product a sample name refers to, if there is one. */
function findProduct(products: Product[], name: string): Product | null {
  const n = name.toLowerCase();
  return products.find((p) => `${p.brand} ${p.name}`.toLowerCase().includes(n) || p.name.toLowerCase().includes(n)) ?? null;
}

function Avatar({ name, size = 'md' }: { name: string; size?: 'sm' | 'md' | 'lg' }) {
  const dim = size === 'lg' ? 'h-20 w-20 text-[22px]' : size === 'sm' ? 'h-9 w-9 text-[12px]' : 'h-12 w-12 text-[15px]';
  return (
    <span aria-hidden className={`${dim} flex shrink-0 items-center justify-center rounded-full bg-[#FBF6EF] font-display font-extrabold text-ink ring-2 ring-white`}>
      {initials(name)}
    </span>
  );
}

function ProductImage({ products, name, className = 'h-28 w-full' }: { products: Product[]; name: string; className?: string }) {
  const p = findProduct(products, name);
  if (p)
    return (
      <Link href={`/p/${p.id}`} aria-label={`${p.brand} ${p.name}`} className="block">
        <Thumb p={p} className={`${className} rounded-2xl`} />
      </Link>
    );
  return <div aria-hidden className={`${className} flex items-center justify-center rounded-2xl bg-[#FBF6EF] text-[12px] text-muted`}>{name}</div>;
}

function Stories({ people, creators }: { people: SamplePerson[]; creators: SampleCreator[] }) {
  const all = [...people.map((p) => p.username), ...creators.map((c) => c.username)];
  return (
    <div role="list" aria-label="Friends and creators" className="no-scrollbar -mx-5 flex gap-5 overflow-x-auto px-5 py-1 md:mx-0 md:px-0">
      {all.map((name) => (
        <div role="listitem" key={name} className="flex w-16 shrink-0 flex-col items-center gap-2">
          <span className="rounded-full border-2 border-ink p-[2px]">
            <Avatar name={name} size="sm" />
          </span>
          <span className="w-full truncate text-center text-[11px] font-semibold text-muted">{name.replace('sample_', '')}</span>
        </div>
      ))}
    </div>
  );
}

function FeedCard({ products, who, text, when, index, product }: { products: Product[]; who: string; text: string; when: string; index: number; product: string }) {
  const [liked, setLiked] = useState(false);
  const [likes, setLikes] = useState(3 + index * 4);
  const toggle = () => {
    setLiked((v) => !v);
    setLikes((n) => (liked ? n - 1 : n + 1));
  };
  return (
    <article className="flex flex-col gap-4 overflow-hidden rounded-3xl border border-[#EADFD2] bg-white">
      <div className="bg-[#FBF6EF] p-4">
        <ProductImage products={products} name={product} className="h-44 w-full" />
      </div>
      <div className="flex flex-col gap-3 px-5 pb-5">
        <div className="flex items-center gap-3">
          <Avatar name={who} size="sm" />
          <div className="flex min-w-0 flex-col">
            <span className="text-[14px] font-bold text-ink">{who}</span>
            <span className="text-[12px] text-muted">{when}</span>
          </div>
        </div>
        <p className="font-display text-[19px] font-bold leading-snug tracking-[-0.01em] text-ink">{text}</p>
        <div className="flex items-center gap-4">
          <button
            type="button"
            aria-pressed={liked}
            onClick={toggle}
            className={`flex items-center gap-2 rounded-full border px-4 py-2 text-[14px] font-bold transition-transform active:scale-95 ${liked ? 'border-ink bg-ink text-white' : 'border-[#EADFD2] bg-white text-ink'}`}
          >
            <span aria-hidden>{liked ? '♥' : '♡'}</span>
            {likes}
          </button>
          <span className="text-[13px] text-muted">Comments coming later</span>
        </div>
      </div>
    </article>
  );
}

function FriendCard({ products, p }: { products: Product[]; p: SamplePerson }) {
  const [following, setFollowing] = useState(false);
  return (
    <article className="flex flex-col gap-5 overflow-hidden rounded-3xl border border-[#EADFD2] bg-white p-5">
      <div className="flex items-center gap-4">
        <Avatar name={p.username} size="lg" />
        <div className="flex min-w-0 flex-col gap-1">
          <h2 className="font-display text-[22px] font-extrabold text-ink">{p.username}</h2>
          <span className="text-[13px] text-muted">{p.isPrivate ? 'Private' : 'Public shelf'} · {p.skin} skin</span>
        </div>
      </div>
      <p className="text-[14px] text-muted">{p.bio}</p>
      {p.isPrivate ? (
        <p className="rounded-2xl bg-[#FBF6EF] px-4 py-3 text-[14px] text-muted">This shelf is private. Follow requests need approval.</p>
      ) : (
        <div className="no-scrollbar -mx-1 grid auto-cols-[140px] grid-flow-col gap-3 overflow-x-auto px-1">
          {p.shelf.map((s) => (
            <div key={s.name} className="flex flex-col gap-2">
              <ProductImage products={products} name={s.name} className="h-32 w-full" />
              <span className="text-[13px] font-semibold leading-tight text-ink">{s.name}</span>
              <span className="text-[11px] font-bold uppercase tracking-[0.06em] text-muted">{s.status}</span>
            </div>
          ))}
        </div>
      )}
      <button
        type="button"
        onClick={() => setFollowing((v) => !v)}
        aria-pressed={following}
        className={`self-start rounded-full border px-5 py-2.5 text-[14px] font-bold ${following ? 'border-ink bg-ink text-white' : 'border-ink bg-white text-ink'}`}
      >
        {following ? 'Following ✓' : p.isPrivate ? 'Request to follow' : 'Follow'}
      </button>
    </article>
  );
}

function CreatorCard({ products, c }: { products: Product[]; c: SampleCreator }) {
  const [following, setFollowing] = useState(false);
  const cover = c.collections.length > 0 ? c.collections[0].title : '';
  return (
    <article className="flex flex-col overflow-hidden rounded-3xl border border-[#EADFD2] bg-white">
      <div className="grid grid-cols-3 gap-1 bg-[#FBF6EF] p-1">
        {['Hydro Boost', 'Moisturizer', 'Sunscreen'].map((n) => (
          <ProductImage key={n} products={products} name={n} className="h-24 w-full" />
        ))}
      </div>
      <div className="flex flex-col gap-4 p-5">
        <div className="flex items-center gap-3">
          <Avatar name={c.username} size="md" />
          <div className="flex min-w-0 flex-col">
            <h2 className="font-display text-[20px] font-extrabold">{c.username}</h2>
            <p className="text-[13px] text-muted">{c.focus}</p>
          </div>
        </div>
        <div className="flex flex-col divide-y divide-line rounded-2xl border border-[#EADFD2]">
          {c.collections.map((col) => (
            <Link key={col.title} href={col.href} className="flex justify-between px-4 py-3 text-[15px] hover:bg-[#FBF7F2]">
              <span className="font-semibold">{col.title}</span>
              <span className="text-muted">{col.count} products →</span>
            </Link>
          ))}
        </div>
        <p className="text-[13px] text-muted">{DISCLOSURE_LABEL[c.disclosure]}{cover ? '' : ''}</p>
        <button
          type="button"
          onClick={() => setFollowing((v) => !v)}
          aria-pressed={following}
          className={`self-start rounded-full border px-5 py-2.5 text-[14px] font-bold ${following ? 'border-ink bg-ink text-white' : 'border-ink bg-white text-ink'}`}
        >
          {following ? 'Following ✓' : 'Follow'}
        </button>
      </div>
    </article>
  );
}

export function CommunityView({ products }: { products: Product[] }) {
  const [tab, setTab] = useState<Tab>('feed');

  return (
    <div className="flex flex-col gap-8 px-5 py-8 md:px-10 md:py-14">
      <header className="flex flex-col gap-3">
        <p className="text-[12px] font-bold uppercase tracking-[0.14em] text-muted">Beauty, shared</p>
        <h1 className="font-display text-[56px] font-extrabold leading-[0.9] tracking-[-0.045em] md:text-[96px]">Community</h1>
      </header>

      <p role="note" className="rounded-2xl bg-[#FBF6EF] px-4 py-3 text-[14px] text-ink">
        <strong>Sample data for layout only.</strong> The people, creators and activity here are made up. Likes and follows change the screen only; nothing is saved yet.
      </p>

      <Stories people={SAMPLE_FRIENDS} creators={SAMPLE_CREATORS} />

      <div role="tablist" aria-label="Community sections" className="flex gap-2 rounded-full bg-[#FBF6EF] p-1.5">
        {TABS.map((t) => {
          const on = tab === t.key;
          return (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={on}
              onClick={() => setTab(t.key)}
              className={`flex-1 rounded-full px-4 py-2.5 text-[15px] font-bold ${on ? 'bg-white text-ink shadow-sm' : 'text-muted hover:text-ink'}`}
            >
              {t.label}
            </button>
          );
        })}
      </div>

      {tab === 'feed' && (
        <section aria-label="Feed" className="grid gap-5 md:grid-cols-2">
          {SAMPLE_FEED.map((f, i) => (
            <FeedCard key={f.text} products={products} who={f.who} text={f.text} when={f.when} index={i} product={f.product} />
          ))}
        </section>
      )}

      {tab === 'friends' && (
        <section aria-label="Friends" className="grid gap-5 md:grid-cols-2">
          {SAMPLE_FRIENDS.map((p) => (
            <FriendCard key={p.username} products={products} p={p} />
          ))}
        </section>
      )}

      {tab === 'creators' && (
        <section aria-label="Creators" className="grid gap-5 md:grid-cols-2">
          {SAMPLE_CREATORS.map((c) => (
            <CreatorCard key={c.username} products={products} c={c} />
          ))}
        </section>
      )}

      <p className="text-[13px] text-muted">
        Your shelf, reviews and collections are private until you choose to share them. You can block or report anyone at any time.
      </p>
    </div>
  );
}
