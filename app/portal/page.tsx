import { redirect } from 'next/navigation';
import { currentUser } from '@/lib/auth';
import Header from '@/components/Header';
import Workspace from '@/components/Workspace';

export default async function Portal() {
  const u = await currentUser();
  if (!u) redirect('/login');
  if (u.role === 'admin') redirect('/admin');
  return <><Header home="/portal" label={u.email} /><Workspace id={u.client_id!} admin={false} /></>;
}
