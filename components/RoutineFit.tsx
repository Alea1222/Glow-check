'use client';

// "How this fits your routine" on a product page (lib/fit.ts):
// where it would go, what it could replace, whether it adds much, and whether it
// works with the products you use now. Says plainly when a check needs data we don't have yet.

import Link from 'next/link';
import { useProfile } from './ProfileProvider';
import { AlertIcon, CheckIcon } from './Icons';
import { fitFor, type FitProduct, type RoutineFit as RF } from '@/lib/fit';

const WHEN: Record<RF['routine'], string> = { morning: 'Morning', evening: 'Evening' };

export function RoutineFit({ product, catalog }: { product: FitProduct; catalog: FitProduct[] }) {
  const { saved, shelf, ready } = useProfile();
  if (!ready) return null;
  const items = saved.map((id) => catalog.find((p) => p.id === id)).filter(Boolean) as FitProduct[];
  if (!items.some((i) => i.id === product.id)) items.push(product);
  const fit = fitFor(product, items, shelf);

  return (
    <section aria-label="How this fits your routine" className="border-b border-line px-4 py-6 md:px-0">
      <div className="mb-3 flex items-baseline justify-between">
        <h2 className="h2">How this fits your routine</h2>
        {fit && (
          <Link href="/routine" className="text-sm font-semibold text-muted underline">
            My routine
          </Link>
        )}
      </div>

      {!fit ? (
        <p className="text-[15px] text-muted">
          Put what you use every day on your{' '}
          <Link href="/saved" className="font-semibold text-ink underline underline-offset-2">
            Using now shelf
          </Link>{' '}
          to see where this would go, what it could replace and whether it works with your products.
        </p>
      ) : (
        <div className="flex flex-col gap-5">
          {fit.routines.map((r) => (
            <div key={r.routine} className="flex flex-col gap-2.5">
              <p className="text-[16px] leading-snug">
                {r.overlaps.length > 0 ? (
                  <>
                    <strong>
                      {WHEN[r.routine]}: {r.step.label.toLowerCase()} step
                    </strong>
                    <span className="text-muted">, where your {r.overlaps.map((o) => o.other.name).join(' and ')} is now</span>
                  </>
                ) : (
                  <>
                    <strong>
                      {WHEN[r.routine]}: step {r.position} of {r.total}
                    </strong>
                    <span className="text-muted">
                      {' '}
                      · {r.step.label}
                      {r.after ? `, after ${r.after.name}` : ', first'}
                      {r.before ? `, before ${r.before.name}` : r.after ? ', last' : ''}
                    </span>
                  </>
                )}
              </p>
              <ul className="flex flex-col gap-2">
                {r.overlaps.map((o) => (
                  <Line key={o.other.id} good={false}>
                    {o.verdict === 'little-new' ? (
                      <>
                        You already use {o.other.brand} {o.other.name}, which also has {o.shared.join(' and ')}. This may not add much.
                      </>
                    ) : (
                      <>
                        Does the same job as your {o.other.brand} {o.other.name}, with {o.shared.length ? `${o.shared[0]} in both but otherwise` : ''} different key ingredients. It would replace it here; most people only need one.
                      </>
                    )}
                  </Line>
                ))}
                {r.notes.map((n) => (
                  <Line key={`${n.with.id}-${n.text}`} good={false}>
                    <span className="font-semibold">With {n.with.name}:</span> {n.text}
                  </Line>
                ))}
                {r.overlaps.length === 0 && r.notes.length === 0 && <Line good>Fills a step you don’t have yet, with no known clashes.</Line>}
              </ul>
            </div>
          ))}
          {fit.missingList.length > 0 && (
            <p className="text-xs text-muted">
              We can’t check how these layer yet, because their full ingredient lists aren’t added: {fit.missingList.join(', ')}.
            </p>
          )}
          <p className="text-xs text-muted">General guidance, not medical advice. A dermatologist can help with your skin.</p>
        </div>
      )}
    </section>
  );
}

function Line({ good, children }: { good: boolean; children: React.ReactNode }) {
  return (
    <li className="flex items-start gap-3 text-[15px] leading-snug">
      {good ? <CheckIcon className="mt-0.5 shrink-0 text-good" label="Good" /> : <AlertIcon className="mt-0.5 shrink-0 text-warn" label="Heads up" />}
      <span>{children}</span>
    </li>
  );
}
