import { getAllProducts } from '@/lib/data';
import { categoryFromSlug } from '@/lib/constants';
import { ResultsView } from './ResultsView';

export const dynamic = 'force-dynamic';

export default async function CategoryPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const category = categoryFromSlug(slug);
  const all = await getAllProducts();
  const products = category ? all.filter((p) => p.category === category) : [];
  return <ResultsView category={category ?? decodeURIComponent(slug).replace(/-/g, ' ')} known={Boolean(category)} products={products} />;
}
