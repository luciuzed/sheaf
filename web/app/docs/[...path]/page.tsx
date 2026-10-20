import { Plus } from 'lucide-react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Breadcrumbs } from '../../../components/breadcrumbs';
import { ContentList } from '../../../components/content-list';
import { ItemActions } from '../../../components/item-actions';
import { MarkdownView } from '../../../components/markdown-view';
import { PageDate } from '../../../components/page-date';
import { TableOfContents } from '../../../components/table-of-contents';
import { findTrail } from '../../../lib/content';
import { getLibrary, getPage } from '../../../lib/server-api';

type Route = { params: Promise<{ path: string[] }> };

async function currentItem({ params }: Route) {
  const { path } = await params;
  const { items, readOnly } = await getLibrary();
  const trail = findTrail(items, path);
  const item = trail.at(-1);
  if (!item) notFound();
  return { item, trail, readOnly };
}

export async function generateMetadata(route: Route) {
  const { item } = await currentItem(route);
  return { title: item.title };
}

export default async function DocsPage(route: Route) {
  const { item, trail, readOnly } = await currentItem(route);
  if (item.kind === 'folder') {
    const parent = encodeURIComponent(item.path.join('/'));
    return (
      <section>
        <Breadcrumbs trail={trail} />
        <div className="content-heading">
          <h1>{item.title}</h1>
          {!readOnly && <ItemActions item={item} />}
        </div>
        {!readOnly && (
          <div className="action-row">
            <Link className="button primary" href={`/new?folder=${parent}`}>
              <Plus size={16} aria-hidden />
              New page
            </Link>
            {item.path.length < 3 && (
              <Link className="button" href={`/new?mode=folder&folder=${parent}`}>
                <Plus size={16} aria-hidden />
                {item.path.length === 1 ? 'New subsection' : 'New topic'}
              </Link>
            )}
            <Link className="button" href={`/new?mode=upload&folder=${parent}`}>Upload Markdown</Link>
          </div>
        )}
        <ContentList items={item.children} readOnly={readOnly} />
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
          <div className="page-meta">
            <span>Updated <PageDate value={page.updatedAt} time /></span>
            {!readOnly && <ItemActions item={item} />}
          </div>
        </header>
        <MarkdownView html={page.html} />
      </article>
      {page.headings.length > 0 && <TableOfContents headings={page.headings} />}
    </div>
  );
}
