import { getAllProducts } from '@/lib/data';
import { RoutineView } from './RoutineView';

export const dynamic = 'force-dynamic';

export default async function RoutinePage() {
  return <RoutineView products={await getAllProducts()} />;
}
