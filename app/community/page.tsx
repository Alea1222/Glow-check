import { getAllProducts } from '@/lib/data';
import { CommunityView } from './CommunityView';

export const dynamic = 'force-dynamic';

export default async function CommunityPage() {
  return <CommunityView products={await getAllProducts()} />;
}
