// Shown when nothing is on the Shelf yet. Explains what it's for, and invites a first product.
// No sample products: this only describes the feature.

import Link from 'next/link';

export function ShelfEmpty({ onAdd }: { onAdd: () => void }) {
  return (
    <section aria-labelledby="shelf-empty-title" className="flex flex-col items-center gap-6 rounded-2xl bg-soft px-6 py-10 text-center">
      {/* A simple drawing of a shelf with three empty spaces */}
      <svg viewBox="0 0 220 110" className="h-24 w-auto text-taupe" aria-hidden>
        <line x1="20" y1="92" x2="200" y2="92" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
        <rect x="32" y="40" width="36" height="52" rx="6" fill="none" stroke="currentColor" strokeWidth="2" strokeDasharray="4 5" />
        <rect x="92" y="28" width="36" height="64" rx="6" fill="none" stroke="currentColor" strokeWidth="2" strokeDasharray="4 5" />
        <rect x="152" y="46" width="36" height="46" rx="6" fill="none" stroke="currentColor" strokeWidth="2" strokeDasharray="4 5" />
      </svg>

      <div className="flex max-w-md flex-col gap-2">
        <h2 id="shelf-empty-title" className="h2">
          Your beauty shelf starts here
        </h2>
        <p className="text-[15px] leading-relaxed text-muted">
          My Shelf keeps track of the products you own, the ones you use every day, and the ones you want to try next.
        </p>
      </div>

      <ul className="grid w-full max-w-md gap-3 text-left text-[15px]">
        <li className="rounded-md bg-canvas px-4 py-3">
          <strong>Owned</strong> <span className="text-muted">· products you already have</span>
        </li>
        <li className="rounded-md bg-canvas px-4 py-3">
          <strong>Currently using</strong> <span className="text-muted">· add a morning or evening routine</span>
        </li>
        <li className="rounded-md bg-canvas px-4 py-3">
          <strong>Wishlist</strong> <span className="text-muted">· products you’d like to try</span>
        </li>
      </ul>

      <p className="text-sm text-muted">Add products here, or tap the heart on any product in Explore.</p>

      <div className="flex w-full max-w-md flex-col gap-3 sm:flex-row sm:justify-center">
        <button type="button" onClick={onAdd} className="btn-primary w-full sm:w-auto sm:px-8">
          Add a product
        </button>
        <Link href="/home" className="btn-secondary w-full sm:w-auto">
          Browse products
        </Link>
      </div>
    </section>
  );
}
