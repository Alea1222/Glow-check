import { notFound } from 'next/navigation';
import { getAllProducts } from '@/lib/data';
import { toFitProduct } from '@/lib/fit';
import { ProductView } from './ProductView';

export const dynamic = 'force-dynamic';

export default async function ProductPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const all = await getAllProducts();
  const product = all.find((p) => p.id === id);
  if (!product) notFound();
  const sameCategory = all.filter((p) => p.category === product.category);
  return <ProductView product={product} sameCategory={sameCategory} catalog={all.map(toFitProduct)} />;
}
