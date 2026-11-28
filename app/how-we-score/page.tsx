import { getAllProducts } from '@/lib/data';
import { WEIGHTS, glowScore } from '@/lib/scoring';
import { CheckIcon } from '@/components/Icons';

export const dynamic = 'force-dynamic';

const FORMULA = [
  { label: 'Experts & ingredients', weight: WEIGHTS.expert, text: 'Dermatologist, chemist and makeup-artist reviews, plus a check of the formula: proven actives, irritants, fragrance and packaging.' },
  { label: 'Real-user reviews', weight: WEIGHTS.users, text: 'The average rating across every store and social site, after removing sponsored, free-product and suspicious reviews.' },
  { label: 'Price vs. similar products', weight: WEIGHTS.price, text: 'The lowest current price compared with other products in the same category.' },
];

const SOURCES = ['Sephora', 'Ulta', 'Amazon', 'Target', 'Walmart', 'Reddit', 'TikTok', 'YouTube', 'Instagram', 'Dermatologist channels'];

const CATCHES = [
  'Store badges like “received free product” or “incentivized review”',
  '#ad, #sponsored and “paid partnership” tags on social posts',
  'Discount codes and affiliate links in the post or caption',
  'Sudden bursts of 5-star reviews in a short time',
  'Accounts that only ever review one brand',
];

export default async function HowWeScore() {
  const all = await getAllProducts();
  const ex = all.find((p) => p.ratingClean !== null);
  const parts = ex ? glowScore(ex, all.filter((p) => p.category === ex.category)) : null;

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-6 px-5 py-6">
      <div className="flex flex-col gap-2">
        <h1 className="h1">No ads. No paid rankings. Here’s the math.</h1>
        <p className="text-[15px] leading-relaxed text-muted">Every product gets a Glow Score out of 100. The same formula is used for every product, and no brand can pay to change it.</p>
      </div>

      <div className="flex flex-col gap-3.5 rounded-md bg-soft p-4">
        <span className="eyebrow">The formula</span>
        {FORMULA.map((f) => (
          <div key={f.label} className="flex flex-col gap-1.5">
            <div className="flex justify-between text-[15px] font-extrabold">
              <span>{f.label}</span>
              <span className="text-brand-dark">{f.weight * 100}%</span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-white">
              <div className="h-2 rounded-full bg-brand" style={{ width: `${f.weight * 100}%` }} />
            </div>
            <p className="text-[13px] leading-relaxed text-muted">{f.text}</p>
          </div>
        ))}
      </div>

      {ex && parts && parts.userPct !== null && (
        <div className="card flex flex-col gap-2.5 p-4">
          <span className="eyebrow">Worked example · {ex.brand} {ex.name}</span>
          {parts.expertPct === null ? (
            <>
              <Line label="Experts & ingredients" value="pending" />
              <Line label={`Real users: ${parts.userPct} × 2/3`} value={((parts.userPct * 2) / 3).toFixed(1)} />
              <Line label={`Price vs. similar: ${parts.pricePct} × 1/3`} value={(parts.pricePct / 3).toFixed(1)} />
            </>
          ) : (
            <>
              <Line label={`Experts & ingredients: ${parts.expertPct} × 40%`} value={(parts.expertPct * WEIGHTS.expert).toFixed(1)} />
              <Line label={`Real users: ${parts.userPct} × 40%`} value={(parts.userPct * WEIGHTS.users).toFixed(1)} />
              <Line label={`Price vs. similar: ${parts.pricePct} × 20%`} value={(parts.pricePct * WEIGHTS.price).toFixed(1)} />
            </>
          )}
          <div className="h-px bg-line" />
          <div className="flex justify-between text-base font-extrabold">
            <span>Glow Score</span>
            <span className="text-brand-dark">{parts.score}</span>
          </div>
        </div>
      )}

      <section className="flex flex-col gap-2">
        <h2 className="h2">When there’s no expert rating yet</h2>
        <p className="text-sm leading-relaxed text-muted">
          We never make up an expert number. Until a product has a sourced expert rating, its score uses real-user reviews and price only, in the same 2-to-1 ratio, and the page says “expert rating pending”.
        </p>
      </section>

      <section className="flex flex-col gap-2.5">
        <h2 className="h2">Where reviews come from</h2>
        <div className="flex flex-wrap gap-1.5">
          {SOURCES.map((s) => (
            <span key={s} className="rounded-full bg-soft px-3 py-1.5 text-[13px] font-bold">
              {s}
            </span>
          ))}
        </div>
      </section>

      <section className="flex flex-col gap-2.5">
        <h2 className="h2">How we catch sponsored reviews</h2>
        {CATCHES.map((c) => (
          <div key={c} className="flex items-start gap-2.5 text-sm leading-snug">
            <CheckIcon size={16} className="mt-0.5 shrink-0 text-good" />
            <span>{c}</span>
          </div>
        ))}
      </section>

      <div className="flex flex-col gap-2.5 rounded-md bg-ink p-4 text-white">
        <span className="text-[15px] font-extrabold">How we make money</span>
        <p className="text-sm leading-relaxed text-[#E2DAE5]">
          When you buy through a store link we may earn a small commission. We always show the cheapest store first, even when another store pays us more. Commissions never affect scores or rankings.
        </p>
      </div>

      <section className="flex flex-col gap-2">
        <h2 className="h2">Your match is separate</h2>
        <p className="text-sm leading-relaxed text-muted">
          The Glow Score is the same for everyone. Your match % only uses your private profile — skin type, shade, scents, avoid list and budget. It never changes a product’s public score.
        </p>
      </section>
    </div>
  );
}

function Line({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-3 text-sm">
      <span>{label}</span>
      <span className="font-bold">{value}</span>
    </div>
  );
}
