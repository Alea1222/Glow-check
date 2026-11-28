'use client';

// Shared pieces for the Community pages: avatars, demo and sponsorship labels, follow and save
// buttons, and product cards. Photos come from the catalogue where we have them. Otherwise the
// product is drawn in its own tint (Thumb), so the grid still looks intentional.

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { tintOf } from '@/components/Bottle';
import { Thumb } from '@/components/ProductBits';
import { useProfile } from '@/components/ProfileProvider';
import { DISCLOSURE_LABEL, type Disclosure, type FollowStatus } from '@/lib/social';
import type { Product } from '@/lib/types';

export function initials(name: string) {
  return name
    .replace(/\(demo\)/i, '')
    .replace(/^sample_/, '')
    .replace(/[^a-zA-Z]/g, ' ')
    .trim()
    .split(' ')
    .filter(Boolean)
    .map((w) => w[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();
}

export function Avatar({ name, size = 'md' }: { name: string; size?: 'sm' | 'md' | 'lg' | 'xl' }) {
  const dim =
    size === 'xl' ? 'h-28 w-28 text-[30px] md:h-36 md:w-36 md:text-[36px]' : size === 'lg' ? 'h-20 w-20 text-[22px]' : size === 'sm' ? 'h-9 w-9 text-[12px]' : 'h-12 w-12 text-[15px]';
  return (
    <span aria-hidden className={`${dim} flex shrink-0 items-center justify-center rounded-full bg-brand-tint font-display font-extrabold text-brand-dark`}>
      {initials(name)}
    </span>
  );
}

/**
 * A product image, or a designed fallback when we don't have a photo. The fallback is a flat tint
 * with the brand and name set like a label, so it reads as intentional. Never an invented photo.
 * size "sm" uses a monogram for small thumbnails, where a name wouldn't fit.
 */
export function ProductArt({ p, className = '', size = 'md' }: { p: Product; className?: string; size?: 'sm' | 'md' | 'lg' }) {
  if (p.imageUrl) return <Thumb p={p} className={className} />;
  const tint = tintOf(p);
  const monogram = p.brand
    .replace(/[^a-zA-Z ]/g, '')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase();
  return (
    <div aria-hidden className={`relative flex flex-col justify-between overflow-hidden p-[8%] ${className}`} style={{ background: tint }}>
      {size === 'sm' || size === 'md' ? (
        // Compact fallback: a brand monogram and the category. The name is shown beside the card, not repeated here.
        <>
          <span className={`flex flex-1 items-center justify-center font-display font-extrabold leading-none text-ink/75 ${size === 'sm' ? 'text-[20px]' : 'text-[44px] md:text-[52px]'}`}>{monogram}</span>
          {size === 'md' && <span className="text-center text-[10px] font-semibold uppercase tracking-[0.14em] text-ink/55">{p.category}</span>}
        </>
      ) : (
        <>
          <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-ink/60">{p.brand}</span>
          <span className={`line-clamp-4 font-display font-extrabold leading-[1.05] tracking-[-0.02em] text-ink/85 ${size === 'lg' ? 'text-[22px] md:text-[26px]' : 'text-[14px] md:text-[15px]'}`}>{p.name}</span>
          <span className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-ink/55">
            <span className="h-px w-5 bg-ink/40" />
            {p.category}
          </span>
        </>
      )}
    </div>
  );
}

/** Marks sample content. Every fictional person, collection and recommendation carries it. */
export function DemoTag({ light = false }: { light?: boolean }) {
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-[10.5px] font-bold uppercase tracking-[0.1em] ${light ? 'bg-white/90 text-ink' : 'bg-soft text-muted'}`}>
      Demo
    </span>
  );
}

/** Sponsorship disclosure. Always shown next to a creator recommendation, never hidden. */
export function DisclosureChip({ value }: { value: Disclosure }) {
  const tone = value === 'none' ? 'bg-soft text-muted' : 'bg-brand-tint text-brand-dark';
  return <span className={`inline-flex rounded-full px-2.5 py-1 text-[11.5px] font-bold ${tone}`}>{DISCLOSURE_LABEL[value]}</span>;
}

export function FollowButton({ status, isPrivate, onToggle, name, size = 'md' }: { status: FollowStatus; isPrivate: boolean; onToggle: () => void; name: string; size?: 'md' | 'lg' }) {
  const label = status === 'following' ? 'Following' : status === 'requested' ? 'Requested' : isPrivate ? 'Request' : 'Follow';
  const pad = size === 'lg' ? 'h-12 px-7 text-[15px]' : 'h-10 px-5 text-[14px]';
  const tone =
    status === 'following'
      ? 'bg-ink text-white hover:bg-black'
      : status === 'requested'
        ? 'bg-soft text-ink hover:bg-line'
        : 'bg-brand text-white hover:bg-brand-dark';
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={`${label}: ${name}`}
      className={`inline-flex items-center gap-1.5 rounded-full font-bold transition-colors duration-200 active:scale-[0.98] ${pad} ${tone}`}
    >
      {status === 'following' && <span aria-hidden>✓</span>}
      {label}
    </button>
  );
}

/**
 * Save to My Shelf. "Saved" only shows once the shelf has the product: for a signed-in user that
 * means the database has confirmed the change. Signed out, the shelf lives in this browser, so it's immediate.
 */
export function SaveToShelfButton({ productId, name, compact = false }: { productId: string; name: string; compact?: boolean }) {
  const { saved, toggleSaved, user, sync } = useProfile();
  const [pendingId, setPendingId] = useState<string | null>(null);
  const isSaved = saved.includes(productId);
  const waiting = Boolean(user) && pendingId === productId;
  const failed = Boolean(user) && sync.rejected.length > 0 && !waiting;

  useEffect(() => {
    if (pendingId && (!user || sync.pending === 0)) setPendingId(null);
  }, [pendingId, user, sync.pending]);

  const onClick = () => {
    if (!isSaved && user) setPendingId(productId);
    toggleSaved(productId);
  };

  if (waiting) return <span className={`inline-flex items-center rounded-full bg-soft px-4 font-bold text-muted ${compact ? 'h-9 text-[12px]' : 'h-10 text-[13px]'}`}>Saving…</span>;
  if (failed && isSaved) return <span role="alert" className="text-[12px] font-bold text-warn">Not saved yet. Check your Shelf.</span>;
  if (isSaved) {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-label={`Remove ${name} from your shelf`}
        className={`inline-flex items-center gap-1.5 rounded-full bg-ink font-bold text-white transition-colors duration-200 hover:bg-black ${compact ? 'h-9 px-3.5 text-[12px]' : 'h-10 px-4 text-[13px]'}`}
      >
        <span aria-hidden>♥</span> On your shelf
      </button>
    );
  }
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`Save ${name} to your shelf`}
      className={`inline-flex items-center gap-1.5 rounded-full border border-ink bg-white font-bold text-ink transition-colors duration-200 hover:bg-soft ${compact ? 'h-9 px-3.5 text-[12px]' : 'h-10 px-4 text-[13px]'}`}
    >
      <span aria-hidden>♡</span> Save
    </button>
  );
}

/** Product image-first card. Links to the product page by exact catalogue id. */
export function ProductCard({ product, rank, action = true }: { product: Product; rank?: number; action?: boolean }) {
  return (
    <article className="group flex flex-col gap-3">
      <div className="relative overflow-hidden rounded-[22px] bg-soft">
        <Link href={`/p/${product.id}`} aria-label={`${product.brand} ${product.name}`} className="block">
          <ProductArt size="md" p={product} className="aspect-square w-full transition-transform duration-500 ease-out group-hover:scale-[1.03]" />
        </Link>
        {rank !== undefined && (
          <span className="absolute left-3 top-3 flex h-8 min-w-8 items-center justify-center rounded-full bg-white px-2 font-display text-[15px] font-extrabold text-ink shadow-sm">
            {rank}
          </span>
        )}
        {action && (
          <div className="absolute right-3 top-3">
            <SaveToShelfButton productId={product.id} name={product.name} compact />
          </div>
        )}
      </div>
      <Link href={`/p/${product.id}`} className="flex flex-col gap-0.5 px-0.5">
        <span className="text-[11.5px] font-bold uppercase tracking-[0.1em] text-muted">{product.brand}</span>
        <span className="line-clamp-2 font-display text-[16px] font-bold leading-snug text-ink">{product.name}</span>
      </Link>
    </article>
  );
}

/** Ranked list row: an elegant numbered line, no box around it. */
export function RankRow({ index, product, inFeed = false }: { index: number; product: Product; inFeed?: boolean }) {
  return (
    <li className="flex min-w-0 items-center gap-3 py-2">
      <span className="w-5 shrink-0 text-center font-display text-[18px] font-extrabold leading-none text-brand">{index + 1}</span>
      <Link href={`/p/${product.id}`} className="h-12 w-10 shrink-0 overflow-hidden rounded-lg bg-soft">
        {product.imageUrl ? <Thumb p={product} className="h-full w-full" /> : <ProductArt size="sm" p={product} className="h-full w-full" />}
      </Link>
      <Link href={`/p/${product.id}`} className="min-w-0 flex-1">
        <span className="block truncate text-[11px] font-bold uppercase tracking-[0.1em] text-muted">{product.brand}</span>
        <span className="block truncate text-[15px] font-bold leading-snug">{product.name}</span>
      </Link>
      {/* In the feed, phones show the list without the save button, so names keep their room. */}
      <span className={inFeed ? "hidden md:block" : ""}>
        <SaveToShelfButton productId={product.id} name={product.name} compact />
      </span>
    </li>
  );
}

/** A collection as a moodboard: one large image and up to two smaller ones. Missing photos use the drawn fallback. */
export function Moodboard({ products, title, note, href, caption = 'below' }: { products: Product[]; title: string; note: string; href?: string; caption?: 'below' | 'none' }) {
  // Nothing from this collection is in the live catalogue yet: say so instead of showing an empty box.
  if (products.length === 0)
    return (
      <div className="flex flex-col gap-2 rounded-[20px] bg-white/70 p-5">
        <div className="flex items-center gap-2"><span className="font-display text-[19px] font-bold">{title}</span><DemoTag /></div>
        <span className="text-[13px] text-muted">{note} Its products aren’t in the live catalogue yet.</span>
      </div>
    );
  const [big, ...rest] = products;
  const small = rest.slice(0, 2);
  // One product: a single full tile. Two: a large tile and one small. Three or more: the moodboard grid.
  const bigSpan = small.length === 0 ? "col-span-3 row-span-2" : "col-span-2 row-span-2";
  const body = (
    <div className="grid h-[200px] grid-cols-3 grid-rows-2 gap-2 md:h-[230px]">
      {big && (
        <div className={`${bigSpan} overflow-hidden rounded-[20px] bg-soft`}>
          <ProductArt size="lg" p={big} className="h-full w-full transition-transform duration-500 group-hover:scale-[1.03]" />
        </div>
      )}
      {small.map((p, i) => (
        <div key={p.id} className={`overflow-hidden rounded-[16px] bg-soft ${small.length === 1 ? "row-span-2" : i === 0 ? "row-span-1" : "row-span-1"}`}>
          <ProductArt size="sm" p={p} className="h-full w-full" />
        </div>
      ))}
    </div>
  );
  return (
    <div className="group flex flex-col gap-3">
      {href ? <Link href={href}>{body}</Link> : body}
      {caption === 'below' && (
      <div className="flex flex-col gap-1">
        <div className="flex items-center gap-2">
          <span className="font-display text-[19px] font-bold leading-tight">{title}</span>
          <DemoTag />
        </div>
        <span className="text-[13px] text-muted">{note}</span>
      </div>
      )}
    </div>
  );
}
