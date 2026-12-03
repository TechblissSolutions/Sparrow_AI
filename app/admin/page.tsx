import { redirect } from 'next/navigation';
import { currentUser } from '@/lib/auth';
import ClientList from '@/components/ClientList';
import Header from '@/components/Header';

export default async function Admin() {
  const u = await currentUser();
  if (u?.role !== 'admin') redirect(u ? '/portal' : '/login');
  return <><Header home="/admin" label="Admin" /><ClientList /></>;
}
