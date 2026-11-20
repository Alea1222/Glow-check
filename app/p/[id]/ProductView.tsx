'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useProfile } from '@/components/ProfileProvider';
import { Reasons, Thumb, TrustMark, VideoPoster } from '@/components/ProductBits';
import { BackIcon, CheckIcon, ChevronIcon, HeartIcon, PlayIcon } from '@/components/Icons';
import { ShelfPicker } from '@/components/ShelfPicker';
import { RoutineFit } from '@/components/RoutineFit';
import { AwardBadge } from '@/components/home/HomeSections';
import { JumpNav, type Jump } from '@/components/JumpNav';
import { Section } from '@/components/Section';
import { toFitProduct, type FitProduct } from '@/lib/fit';
import { recordView } from '@/lib/recent';
import { dupesFor, glowScore, lowestPrice, matchFor } from '@/lib/scoring';
import type { Product, Video } from '@/lib/types';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** "2026-11-19" → "Nov 19, 2026" (read as a plain date, so no time zone can shift the day). */
const formatDay = (iso: string) => {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return y && m && d ? `${MONTHS[m - 1]} ${d}, ${y}` : iso;
};

type VTab = 'all' | 'review' | 'howto';

const JUMPS: Jump[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'videos', label: 'Videos' },
  { id: 'reviews', label: 'Reviews' },
  { id: 'inside', label: 'Ingredients' },
  { id: 'prices', label: 'Prices' },
];

/** "Ulta" or "cerave.com": where an ingredient list was copied from. */
const sourceName = (url: string) => {
  try {
    const host = new URL(url).hostname.replace(/^www\./, '');
    return host === 'ulta.com' ? 'Ulta' : host;
  } catch {
    return 'source';
  }
};
/** A drug-facts active with its strength, e.g. "Zinc Oxide 10%". */
const isActive = (i: string) => /\d(\.\d+)?\s*%\)?$/.test(i.trim());

export function ProductView({ product: p, sameCategory, catalog }: { product: Product; sameCategory: Product[]; catalog: FitProduct[] }) {
  const router = useRouter();
  const { profile, updateProfile, saved, toggleSaved, compare, toggleCompare } = useProfile();
  const hide = profile.hideSponsored;
  const parts = glowScore(p, sameCategory);
  const m = matchFor(p, profile);
  const low = lowestPrice(p);
  const prices = [...p.prices].sort((a, b) => a.price - b.price);
  const dupes = dupesFor(p, sameCategory);
  const isSaved = saved.includes(p.id);
  const rating = hide ? p.ratingClean : p.ratingAll;
  useEffect(() => recordView(p.id), [p.id]);

  // ---- videos ----
  const [vtab, setVtab] = useState<VTab>('all');
  const [vi, setVi] = useState(0);
  const [playing, setPlaying] = useState(false);
  const visible = useMemo(() => p.videos.filter((v) => !(hide && v.sponsored === true)), [p.videos, hide]);
  const counts = { all: visible.length, review: visible.filter((v) => v.type === 'review').length, howto: visible.filter((v) => v.type === 'howto').length };
  const list = visible.filter((v) => vtab === 'all' || v.type === vtab);
  const vid: Video | undefined = list[Math.min(vi, list.length - 1)];
  const hiddenSponsoredVideos = p.videos.length - visible.length;
  const pick = (k: number) => {
    setVi(k);
    setPlaying(false);
  };

  // ---- reviews (only when we hold individual reviews) ----
  const reviews = useMemo(() => p.reviews.filter((r) => !(hide && (r.flag === 'sponsored' || r.flag === 'free'))), [p.reviews, hide]);
  const [ri, setRi] = useState(0);
  const rev = reviews[ri % Math.max(reviews.length, 1)];

  return (
    <div className="flex flex-col">
      <div className="flex items-center justify-between border-b border-line px-2 md:hidden">
        <button type="button" aria-label="Back" onClick={() => router.back()} className="flex h-11 w-11 items-center justify-center">
          <BackIcon />
        </button>
        <span className="font-display text-[17px] font-extrabold tracking-tight">glow check</span>
        <button type="button" aria-label={isSaved ? 'Remove from saved' : 'Save product'} aria-pressed={isSaved} onClick={() => toggleSaved(p.id)} className="flex h-11 w-11 items-center justify-center">
          <HeartIcon filled={isSaved} className={isSaved ? 'text-brand' : ''} />
        </button>
      </div>
      <JumpNav items={JUMPS} />

      <div className="grid grid-cols-1 md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] md:gap-8 md:px-6 md:pt-6">
        {/* left: header */}
        <div id="overview" className="flex min-w-0 scroll-mt-14 flex-col">
          <div className="flex flex-col gap-4 px-4 pt-4 md:flex-row md:gap-3.5 md:px-0">
            <div className="flex shrink-0 flex-col gap-1">
              <Thumb p={p} className="h-[240px] w-full rounded-xl md:h-56 md:w-44 md:rounded-md" />
              {p.imageUrl?.includes('openbeautyfacts.org') && (
                // Open Beauty Facts photos are CC BY-SA: credit the source.
                <a href="https://world.openbeautyfacts.org" target="_blank" rel="noopener noreferrer" className="text-[10px] text-muted underline">
                  Photo: Open Beauty Facts
                </a>
              )}
              {p.imageUrl?.startsWith('/products/') && (
                // Official brand photos, used for the demo only (scripts/fetch-photos.mjs).
                <span className="text-[10px] leading-tight text-muted md:max-w-44">Photo © {p.brand}. Demo only.</span>
              )}
            </div>
            <div className="flex min-w-0 flex-1 flex-col gap-1 pt-1">
              <span className="text-sm text-muted">{p.brand}</span>
              <h1 className="font-display text-[28px] font-extrabold leading-[1.05] tracking-tight md:text-[25px]">{p.name}</h1>
              {(p.awards ?? []).length > 0 && (
                <span className="mt-1 flex flex-wrap gap-1.5">
                  {p.awards!.map((aw) => (
                    <AwardBadge key={`${aw.name}-${aw.year}`} award={aw} />
                  ))}
                </span>
              )}
              <span className="mt-1 text-sm text-muted">
                {[p.category, p.size, p.fragrance ? 'contains fragrance' : 'fragrance-free'].filter(Boolean).join(' · ')}
              </span>
              <button
                type="button"
                aria-pressed={isSaved}
                onClick={() => toggleSaved(p.id)}
                className="mt-2 hidden h-9 items-center gap-2 self-start rounded border border-[#DADADA] px-3 text-sm font-semibold md:inline-flex"
              >
                <HeartIcon size={16} filled={isSaved} className={isSaved ? 'text-brand' : ''} /> {isSaved ? 'Saved' : 'Save'}
              </button>
            </div>
          </div>

          <div className="mx-4 mb-6 mt-4 grid grid-cols-3 gap-1.5 md:mx-0">
            <div className="stat bg-ink text-white">
              <div className="stat-num">{m.match}%</div>
              <div className="text-xs">your match</div>
            </div>
            <a href={p.ratingUrl ?? '#reviews'} target={p.ratingUrl ? '_blank' : undefined} rel="noopener noreferrer" className="stat bg-brand-tint">
              <div className="stat-num">{rating === null ? '—' : `${rating.toFixed(1)}★`}</div>
              <div className="text-xs text-[#4A4458]">{rating === null || p.reviewCount === null ? 'rating pending' : `${p.reviewCount.toLocaleString()} reviews`}</div>
            </a>
            <a href="#prices" className="stat bg-good-tint">
              <div className="stat-num">${low.price.toFixed(2)}</div>
              <div className="text-xs text-good-dark">
                lowest of {prices.length} store{prices.length === 1 ? '' : 's'}
              </div>
            </a>
          </div>

          {/* fit */}
          <Section
            title="Fit for you"
            aside={
              <Link href="/profile" className="text-sm font-semibold text-muted underline">
                Edit profile
              </Link>
            }
          >
            <Reasons reasons={m.reasons} />
          </Section>
        </div>

        {/* right: video first */}
        <div className="flex min-w-0 flex-col">
          <ShelfPicker productId={p.id} />
          <RoutineFit product={toFitProduct(p)} catalog={catalog} />

          <section id="videos" aria-label="Videos" className="scroll-mt-16 bg-night text-white md:rounded-md">
            <div className="flex items-baseline justify-between px-4 pb-2.5 pt-3.5">
              <h2 className="h2">Videos</h2>
              {vid && (
                <span className="text-[13px] text-[#A9A9A9]">
                  {Math.min(vi, list.length - 1) + 1} of {list.length}
                </span>
              )}
            </div>
            {p.videos.length === 0 ? (
              <p className="px-4 pb-5 text-sm text-[#CFCFCF]">No videos yet for this product.</p>
            ) : (
              <>
                <div role="tablist" className="flex gap-1.5 px-4 pb-3">
                  {(
                    [
                      ['all', `All ${counts.all}`],
                      ['review', `Reviews ${counts.review}`],
                      ['howto', `How-to ${counts.howto}`],
                    ] as [VTab, string][]
                  ).map(([k, label]) => (
                    <button
                      key={k}
                      type="button"
                      role="tab"
                      aria-selected={vtab === k}
                      disabled={k !== 'all' && counts[k] === 0}
                      onClick={() => {
                        setVtab(k);
                        pick(0);
                      }}
                      className={`h-8 rounded border px-3 text-[13px] font-semibold disabled:opacity-40 ${vtab === k ? 'border-white bg-white text-night' : 'border-[#555] text-white'}`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                {vid && (
                  <div className={`relative w-full bg-black ${playing && vid.platform === 'TikTok' ? 'mx-auto aspect-[9/16] max-h-[640px] max-w-[360px]' : 'aspect-video'}`}>
                    {playing && vid.platform === 'YouTube' && vid.videoId ? (
                      <iframe
                        className="absolute inset-0 h-full w-full"
                        src={`https://www.youtube-nocookie.com/embed/${vid.videoId}?autoplay=1&rel=0`}
                        title={vid.title}
                        allow="autoplay; encrypted-media; picture-in-picture"
                        allowFullScreen
                      />
                    ) : playing && vid.platform === 'TikTok' && vid.videoId ? (
                      // TikTok's official embed player.
                      <iframe
                        className="absolute inset-0 h-full w-full"
                        src={`https://www.tiktok.com/player/v1/${vid.videoId}?autoplay=1&rel=0&description=1`}
                        title={vid.title}
                        allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
                        allowFullScreen
                      />
                    ) : (
                      <button type="button" onClick={() => setPlaying(true)} aria-label={`Play: ${vid.title}`} className="absolute inset-0 h-full w-full">
                        <VideoPoster v={vid} />
                        <span className="absolute inset-0 flex items-center justify-center">
                          <span className="flex h-16 w-16 items-center justify-center rounded-full bg-white/95 text-night">
                            <PlayIcon size={26} />
                          </span>
                        </span>
                        <span className="absolute left-3 top-3">
                          <TrustMark sponsored={vid.sponsored} light />
                        </span>
                      </button>
                    )}
                  </div>
                )}
                {vid && (
                  <div className="px-4 pt-3">
                    <p className={`text-[11px] font-bold uppercase tracking-[0.06em] ${vid.type === 'review' ? 'text-[#C9B8FF]' : 'text-[#9FE0B5]'}`}>
                      {vid.type === 'review' ? 'Review' : 'How-to'}
                    </p>
                    <p className="font-display text-lg font-bold leading-snug">{vid.title}</p>
                    <p className="mt-0.5 text-[13px] text-[#BDBDBD]">
                      {vid.creator} · {vid.platform}{' '}
                      <a href={vid.url} target="_blank" rel="noopener noreferrer" className="ml-1 text-white underline">
                        Open
                      </a>
                    </p>
                  </div>
                )}
                <div className="no-scrollbar flex gap-2 overflow-x-auto px-4 pb-4 pt-3">
                  {list.map((v, k) => {
                    const on = k === Math.min(vi, list.length - 1);
                    return (
                      <button
                        key={v.url}
                        type="button"
                        aria-label={v.title}
                        aria-pressed={on}
                        onClick={() => pick(k)}
                        className={`relative aspect-video w-[120px] shrink-0 overflow-hidden rounded border-2 ${on ? 'border-white' : 'border-transparent opacity-80'}`}
                      >
                        <VideoPoster v={v} compact />
                        <span className="absolute bottom-1 left-1 rounded-sm bg-black/75 px-1 text-[10px] font-bold">{v.type === 'review' ? 'Review' : 'How-to'}</span>
                      </button>
                    );
                  })}
                </div>
                {hide && hiddenSponsoredVideos > 0 && (
                  <p className="px-4 pb-4 text-xs text-[#A9A9A9]">
                    {hiddenSponsoredVideos} sponsored or brand video{hiddenSponsoredVideos === 1 ? '' : 's'} hidden.{' '}
                    <button type="button" className="underline" onClick={() => updateProfile({ hideSponsored: false })}>
                      Show them
                    </button>
                  </p>
                )}
              </>
            )}
          </section>

          {/* steps */}
          {p.howTo.length > 0 && (
            <Section title="How to use it" sub={`From the brand’s directions${counts.howto ? ' and the how-to videos above' : ''}.`}>
              <ol className="flex flex-col gap-3">
                {p.howTo.map((t, i) => (
                  <li key={t} className="flex items-start gap-3.5 text-[16px] leading-snug">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-[1.5px] border-ink font-display text-sm font-extrabold">{i + 1}</span>
                    <span className="pt-0.5">{t}</span>
                  </li>
                ))}
              </ol>
            </Section>
          )}

          {/* what people say */}
          <Section
            id="reviews"
            title="What people say"
            aside={rating !== null && <span className="font-display text-[26px] font-extrabold leading-none">{rating.toFixed(1)}★</span>}
            sub={
              <>
                {rating === null || p.reviewCount === null ? 'No rating just for this product yet' : `From ${p.reviewCount.toLocaleString()} reviews`}
                {rating === null ? (
                  p.ratingSource ? `. ${p.ratingSource}.` : '.'
                ) : p.ratingSource ? (
                  <>
                    {' '}
                    on{' '}
                    <a href={p.ratingUrl} target="_blank" rel="noopener noreferrer" className="underline">
                      {p.ratingSource}
                    </a>
                  </>
                ) : (
                  ` across ${p.siteCount} sites`
                )}
              </>
            }
          >
            {/* Only what a real review or video said; an empty side is hidden, never filled in. */}
            {(p.love || p.complaint) && (
              <div className={`grid gap-3 text-[15px] leading-snug ${p.love && p.complaint ? 'md:grid-cols-2' : ''}`}>
                {p.love && (
                  <div className="border-l-[3px] border-good pl-3.5">
                    <p className="mb-0.5 text-[13px] font-bold text-good">Loved</p>
                    {p.love}
                  </div>
                )}
                {p.complaint && (
                  <div className="border-l-[3px] border-warn pl-3.5">
                    <p className="mb-0.5 text-[13px] font-bold text-warn">Watch out</p>
                    {p.complaint}
                  </div>
                )}
              </div>
            )}
            {rev && (
              <div className="mt-5 rounded-lg bg-soft p-4">
                <div className="flex justify-between text-[13px] text-muted">
                  <span>
                    <strong className="text-ink">{rev.source}</strong>
                    {rev.skinType ? ` · ${rev.skinType} skin` : ''}
                  </span>
                  <span className="text-ink" aria-label={`${rev.rating} out of 5 stars`}>
                    {'★'.repeat(rev.rating)}
                    {'☆'.repeat(5 - rev.rating)}
                  </span>
                </div>
                <p className="mt-2 font-display text-[19px] font-bold leading-snug">“{rev.body}”</p>
                {reviews.length > 1 && (
                  <div className="mt-3 flex items-center justify-between">
                    <button type="button" aria-label="Previous review" onClick={() => setRi((ri - 1 + reviews.length) % reviews.length)} className="flex h-10 w-10 items-center justify-center rounded-full border border-[#DADADA] bg-white">
                      <BackIcon size={16} />
                    </button>
                    <span className="text-[13px] text-muted">
                      {(ri % reviews.length) + 1} of {reviews.length}
                    </span>
                    <button type="button" aria-label="Next review" onClick={() => setRi((ri + 1) % reviews.length)} className="flex h-10 w-10 items-center justify-center rounded-full border border-[#DADADA] bg-white">
                      <ChevronIcon />
                    </button>
                  </div>
                )}
              </div>
            )}
          </Section>

          {/* what's inside: key ingredients, then the full list exactly as copied (or a clear "not added yet") */}
          <Section
            id="inside"
            title="What’s inside"
            aside={p.ingredients && p.ingredients.length > 0 ? <span className="text-sm text-muted">{p.ingredients.length} ingredients</span> : null}
          >
            {p.keyIngredients.length > 0 && (
              <ul className="divide-y divide-line rounded-lg border border-line">
                {p.keyIngredients.map((k) => (
                  <li key={k.name} className="flex items-baseline justify-between gap-4 px-4 py-3">
                    <span className="text-[15px] font-bold">{k.name}</span>
                    <span className="text-right text-sm text-muted">{k.does}</span>
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm">
              <span className="inline-flex items-center gap-1.5">
                {p.fragrance ? <span className="text-warn">●</span> : <CheckIcon size={14} className="text-good" />}
                {p.fragrance ? 'Contains fragrance' : 'Fragrance-free'}
              </span>
              {p.essentialOils !== undefined && (
                <span className="inline-flex items-center gap-1.5">
                  {p.essentialOils ? <span className="text-warn">●</span> : <CheckIcon size={14} className="text-good" />}
                  {p.essentialOils ? 'Has essential oils' : 'No essential oils'}
                </span>
              )}
            </p>
            {p.ingredients && p.ingredients.length > 0 ? (
              <details className="group mt-4 rounded-lg border border-line">
                <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-3 text-[15px] font-semibold [&::-webkit-details-marker]:hidden">
                  Full ingredient list
                  <ChevronIcon className="transition-transform group-open:rotate-90" />
                </summary>
                <div className="border-t border-line px-4 py-3 text-sm leading-relaxed text-[#4A4A4A]">
                  {p.ingredients.some(isActive) && (
                    <p className="mb-2">
                      <strong className="text-ink">Active: </strong>
                      {p.ingredients.filter(isActive).join(', ')}
                    </p>
                  )}
                  <p>
                    {p.ingredients.some(isActive) && <strong className="text-ink">Inactive: </strong>}
                    {p.ingredients.filter((i) => !isActive(i)).join(', ')}
                  </p>
                  {p.ingredientsUrl && (
                    <p className="mt-3 text-xs text-muted">
                      Copied from{' '}
                      <a href={p.ingredientsUrl} target="_blank" rel="noopener noreferrer" className="underline">
                        {sourceName(p.ingredientsUrl)}
                      </a>
                      . Formulas change: check the box before you buy if you avoid an ingredient.
                    </p>
                  )}
                </div>
              </details>
            ) : (
              <p className="mt-4 text-sm text-muted">Full ingredient list not added yet. We only add it when it’s copied from the brand, a store page or the box.</p>
            )}
          </Section>

          {/* experts */}
          <Section title="Experts">
            {p.experts.length > 0 ? (
              p.experts.map((e) => (
                <div key={e.who} className="mb-3 border-l-[3px] border-brand pl-3.5 last:mb-0">
                  <p className="text-[17px] leading-snug">{e.take}</p>
                  {e.url ? (
                    <a href={e.url} target="_blank" rel="noopener noreferrer" className="mt-1 inline-block text-sm text-muted underline">
                      {e.who} · {e.source}
                    </a>
                  ) : (
                    <p className="mt-1 text-sm text-muted">
                      {e.who} · {e.source}
                    </p>
                  )}
                </div>
              ))
            ) : (
              <p className="text-[15px] text-muted">No sourced expert review yet. We only show real expert opinions with a link to where they said it.</p>
            )}
          </Section>

          {/* cheaper picks */}
          <Section title="Cheaper picks" sub={dupes.length > 0 ? 'Share a key ingredient and score nearly as well.' : undefined}>
            {dupes.length > 0 ? (
              <div className="flex flex-col gap-2.5">
                {dupes.map((d) => (
                  <Link key={d.product.id} href={`/p/${d.product.id}`} className="flex items-center gap-3 rounded-lg border border-line p-3 hover:border-ink">
                    <Thumb p={d.product} className="h-[54px] w-11 shrink-0 rounded" />
                    <span className="min-w-0 flex-1">
                      <span className="block text-base font-bold leading-tight">
                        {d.product.brand} {d.product.name}
                      </span>
                      <span className="block text-[13px] text-muted">also has {d.shared}</span>
                    </span>
                    <span className="text-right">
                      <span className="block text-base font-extrabold">${lowestPrice(d.product).price.toFixed(2)}</span>
                      <span className="block text-[13px] font-bold text-good">save ${d.save.toFixed(2)}</span>
                    </span>
                  </Link>
                ))}
              </div>
            ) : (
              <p className="mt-1 text-[15px] text-muted">
                {parts.score === null
                  ? 'We can’t compare value until this product has a rating of its own.'
                  : 'Nothing cheaper scores as well. This is already a best-value pick.'}
              </p>
            )}
          </Section>

          {/* prices */}
          <Section id="prices" title="Prices" aside={<span className="text-sm text-muted">{prices.length} store{prices.length === 1 ? '' : 's'}</span>}>
            <div className="divide-y divide-line overflow-hidden rounded-lg border border-line">
              {prices.map((r, i) => (
                <div key={r.store} className={`flex items-center justify-between gap-3 px-4 py-3 text-base ${i === 0 ? 'bg-good-tint/60' : ''}`}>
                  <span>
                    {r.store}
                    {i === 0 && <span className="ml-2 text-xs font-bold text-good">lowest</span>}
                  </span>
                  <span className="flex items-center gap-3">
                    <strong>${r.price.toFixed(2)}</strong>
                    {r.url && (
                      <a href={r.url} target="_blank" rel="noopener noreferrer sponsored" className="text-sm font-semibold underline">
                        Buy
                      </a>
                    )}
                  </span>
                </div>
              ))}
            </div>
            <p className="mt-3 text-xs text-muted">
              Prices checked {p.isSample ? '— sample data' : p.pricesChecked ? formatDay(p.pricesChecked) : 'date not recorded'}. {parts.score === null ? 'Glow Score pending (no rating just for this product yet)' : `Glow Score ${parts.score}`}
              {parts.score !== null && parts.expertPending ? ' (expert rating pending)' : ''} ·{' '}
              <Link href="/how-we-score" className="underline">
                how it works
              </Link>
            </p>
            <button
              type="button"
              aria-pressed={compare.includes(p.id)}
              onClick={() => toggleCompare(p.id)}
              className={`mt-4 h-11 w-full rounded-md border-[1.5px] border-ink text-sm font-bold ${compare.includes(p.id) ? 'bg-good-tint' : ''}`}
            >
              {compare.includes(p.id) ? '✓ In compare' : '+ Add to compare'}
            </button>
          </Section>
        </div>
      </div>

      <div className="fixed inset-x-0 bottom-[72px] z-20 border-t border-line bg-white md:bottom-0">
        <div className="mx-auto flex max-w-5xl items-center gap-3 px-4 py-2.5">
          <div className="flex flex-col">
            <span className="font-display text-[21px] font-extrabold">${low.price.toFixed(2)}</span>
            <span className="text-xs text-muted">{low.store}</span>
          </div>
          {low.url ? (
            <a href={low.url} target="_blank" rel="noopener noreferrer sponsored" className="btn-primary flex-1">
              Buy
            </a>
          ) : (
            <button type="button" disabled className="btn-primary flex-1">
              Buy link coming soon
            </button>
          )}
        </div>
      </div>
      <div className="h-20" />
    </div>
  );
}
