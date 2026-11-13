import { getAllProducts } from '@/lib/data';
import { HomeView } from './HomeView';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const products = await getAllProducts();
  return <HomeView products={products} />;
}
