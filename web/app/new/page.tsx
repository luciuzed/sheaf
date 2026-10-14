import { redirect } from 'next/navigation';
import { CreateFlow } from '../../components/create-flow';
import { folderOptions } from '../../lib/content';
import { getLibrary } from '../../lib/server-api';

export const metadata = { title: 'New section' };

type Route = { searchParams: Promise<{ folder?: string }> };

export default async function NewPage({ searchParams }: Route) {
  const { items, readOnly } = await getLibrary();
  if (readOnly) redirect('/');

  const { folder } = await searchParams;
  const parents = folderOptions(items).filter(option => option.path.length < 3);
  const initial = parents.find(option => option.path.join('/') === folder);
  const path = initial?.path ?? [];

  return <CreateFlow key={path.join('/')} parents={parents} initial={path} />;
}
