import { getAllProducts } from '@/lib/data';
import { CATEGORY_TREE, categoryFromSlug, groupFromSlug } from '@/lib/constants';
import { ResultsView } from './ResultsView';

export const dynamic = 'force-dynamic';

export default async function CategoryPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const all = await getAllProducts();
  // How many products each category has, for the tabs and the "live now" hint.
  const counts: Record<string, number> = {};
  for (const p of all) counts[p.category] = (counts[p.category] ?? 0) + 1;

  // A big group (Skincare, Makeup, Hair, Body): every product in it.
  const group = groupFromSlug(slug);
  if (group) {
    const subs = CATEGORY_TREE[group].subs;
    return <ResultsView title={group} group={group} isGroup known products={all.filter((p) => subs.includes(p.category))} counts={counts} />;
  }
  const category = categoryFromSlug(slug);
  const products = category ? all.filter((p) => p.category === category) : [];
  return (
    <ResultsView
      title={category ?? decodeURIComponent(slug).replace(/-/g, ' ')}
      known={Boolean(category)}
      products={products}
      counts={counts}
    />
  );
}
