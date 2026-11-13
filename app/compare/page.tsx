import { getAllProducts } from '@/lib/data';
import { CompareView } from './CompareView';

export const dynamic = 'force-dynamic';

export default async function ComparePage() {
  return <CompareView products={await getAllProducts()} />;
}
