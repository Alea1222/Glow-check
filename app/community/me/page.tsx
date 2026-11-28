import { getAllProducts } from '@/lib/data';
import { MeView } from './MeView';

export const dynamic = 'force-dynamic';

// Your own Community page (demo). Rankings come from your shelf, in this browser only.
export default async function MyCommunityPage() {
  return <MeView products={await getAllProducts()} />;
}
