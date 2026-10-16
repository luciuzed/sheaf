import { redirect } from 'next/navigation';
import { CreateFlow } from '../../components/create-flow';
import { folderOptions } from '../../lib/content';
import { getLibrary } from '../../lib/server-api';

export const metadata = { title: 'New' };

type Route = { searchParams: Promise<{ mode?: string; folder?: string }> };

export default async function NewPage({ searchParams }: Route) {
  const { items, readOnly } = await getLibrary();
  if (readOnly) redirect('/');

  const { mode, folder } = await searchParams;
  const folderMode = mode === 'folder';
  const folders = folderOptions(items);
  const parents = folderMode ? folders.filter(option => option.path.length < 3) : folders;
  const initial = parents.find(option => option.path.join('/') === folder);
  const path = initial?.path ?? [];

  const key = mode + ':' + path.join('/');
  return <CreateFlow key={key} folderMode={folderMode} uploadMode={mode === 'upload'} parents={parents} initial={path} />;
}
