import { notFound } from 'next/navigation';
import { Breadcrumbs } from '../../../components/breadcrumbs';
import { ContentList } from '../../../components/content-list';
import { MarkdownView } from '../../../components/markdown-view';
import { PageDate } from '../../../components/page-date';
import { TableOfContents } from '../../../components/table-of-contents';
import { findTrail } from '../../../lib/content';
import { getLibrary, getPage } from '../../../lib/server-api';

type Route = { params: Promise<{ path: string[] }> };

async function currentItem({ params }: Route) {
  const { path } = await params;
  const { items } = await getLibrary();
  const trail = findTrail(items, path);
  const item = trail.at(-1);
  if (!item) notFound();
  return { item, trail };
}

export async function generateMetadata(route: Route) {
  const { item } = await currentItem(route);
  return { title: item.title };
}

export default async function DocsPage(route: Route) {
  const { item, trail } = await currentItem(route);
  if (item.kind === 'folder') {
    return (
      <section>
        <Breadcrumbs trail={trail} />
        <h1>{item.title}</h1>
        <ContentList items={item.children} />
      </section>
    );
  }

  const page = await getPage(item.path);
  return (
    <div className="reading-layout">
      <article className="reading-article">
        <Breadcrumbs trail={trail} />
        <header className="page-heading">
          <h1>{page.title}</h1>
          <div className="page-meta">Updated <PageDate value={page.updatedAt} time /></div>
        </header>
        <MarkdownView html={page.html} />
      </article>
      {page.headings.length > 0 && <TableOfContents headings={page.headings} />}
    </div>
  );
}
