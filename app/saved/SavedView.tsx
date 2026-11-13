'use client';

import { useProfile } from '@/components/ProfileProvider';
import { ProductCard } from '@/components/ProductBits';
import type { Product } from '@/lib/types';

export function SavedView({ products }: { products: Product[] }) {
  const { saved, ready } = useProfile();
  const list = saved.map((id) => products.find((p) => p.id === id)).filter(Boolean) as Product[];

  return (
    <div className="flex flex-col gap-3 px-5 py-6">
      <h1 className="h1">Saved</h1>
      {ready && list.length === 0 && (
        <p className="rounded-md bg-soft p-6 text-center text-sm leading-relaxed text-muted">Nothing saved yet. Tap the heart on any product to save it.</p>
      )}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {list.map((p) => (
          <ProductCard key={p.id} p={p} all={products.filter((x) => x.category === p.category)} showCompare={false} />
        ))}
      </div>
    </div>
  );
}
