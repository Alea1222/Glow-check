import { getAllProducts } from '@/lib/data';
import { SavedView } from './SavedView';

export const dynamic = 'force-dynamic';

export default async function SavedPage() {
  return <SavedView products={await getAllProducts()} />;
}
