import { notFound, redirect } from 'next/navigation';
import { Editor } from '../../../components/editor';
import { docUrl, findTrail } from '../../../lib/content';
import { getLibrary, getPage } from '../../../lib/server-api';

export const metadata = { title: 'Edit page' };

type Route = { params: Promise<{ path: string[] }> };

export default async function EditPage({ params }: Route) {
  const { path } = await params;
  const { items, readOnly } = await getLibrary();
  const item = findTrail(items, path).at(-1);
  if (item?.kind !== 'page') notFound();
  if (readOnly) redirect(docUrl(item.path));

  const page = await getPage(item.path);
  return (
    <Editor
      key={page.path.join('/')}
      directory={page.path.slice(0, -1)}
      initialTitle={page.title}
      initialBody={page.body}
      previous={page.path}
    />
  );
}
