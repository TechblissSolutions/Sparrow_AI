import { redirect } from 'next/navigation';
import { currentUser } from '@/lib/auth';
import Header from '@/components/Header';
import Workspace from '@/components/Workspace';

export default async function ClientPage({ params }: { params: Promise<{ id: string }> }) {
  const u = await currentUser();
  if (u?.role !== 'admin') redirect(u ? '/portal' : '/login');
  return <><Header home="/admin" label="Admin" /><Workspace id={Number((await params).id)} admin /></>;
}
