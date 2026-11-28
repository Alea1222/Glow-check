import { notFound } from 'next/navigation';
import { getAllProducts } from '@/lib/data';
import { sampleProfile } from '../sampleData';
import { ProfileView } from './ProfileView';

export const dynamic = 'force-dynamic';

// A sample (demo) profile. Only catalogue products are shown; nothing here reads real account data.
export default async function SampleProfilePage({ params }: { params: Promise<{ username: string }> }) {
  const { username } = await params;
  const profile = sampleProfile(username);
  if (!profile) notFound();
  return <ProfileView profile={profile} products={await getAllProducts()} />;
}
