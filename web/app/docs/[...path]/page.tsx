import { notFound } from 'next/navigation';
import { ContentList } from '../../../components/content-list';
import { findItem } from '../../../lib/content';
import { getLibrary, getPage } from '../../../lib/server-api';

type Route = { params: Promise<{ path: string[] }> };

async function currentItem({ params }: Route) {
  const { path } = await params;
  const { items } = await getLibrary();
  const item = findItem(items, path);
  if (!item) notFound();
  return item;
}

export async function generateMetadata(route: Route) {
  const item = await currentItem(route);
  return { title: item.title };
}

export default async function DocsPage(route: Route) {
  const item = await currentItem(route);
  if (item.kind === 'folder') {
    return (
      <section>
        <h1>{item.title}</h1>
        <ContentList items={item.children} />
      </section>
    );
  }

  const page = await getPage(item.path);
  return (
    <article>
      <h1 className="page-heading">{page.title}</h1>
      <div className="markdown" dangerouslySetInnerHTML={{ __html: page.html }} />
    </article>
  );
}
