import { FileText, FolderPlus, Plus, Upload } from 'lucide-react';
import Link from 'next/link';
import { PageDate } from '../components/page-date';
import { docUrl, recentPages } from '../lib/content';
import { getLibrary } from '../lib/server-api';

function EmptyLibrary({ readOnly, hasFolders }: { readOnly: boolean; hasFolders: boolean }) {
  if (readOnly) {
    return (
      <div className="empty-state">
        <h2>No Markdown pages yet</h2>
        <p>Add files on the host and refresh, or choose another folder in Settings.</p>
      </div>
    );
  }

  let message = 'This folder is empty. Add Markdown files and refresh, or create a section.';
  if (hasFolders) message = 'Create a page or upload Markdown to add your first document.';

  return (
    <div className="empty-state">
      <h2>Nothing here yet</h2>
      <p>{message}</p>
      <Link className="button" href={hasFolders ? '/new' : '/new?mode=folder'}>
        {hasFolders ? 'Create a page' : 'Create your first section'}
      </Link>
    </div>
  );
}

export default async function Home() {
  const { items, readOnly } = await getLibrary();
  const recent = recentPages(items);

  return (
    <section>
      <h1>Documentation</h1>
      {!readOnly && (
        <div className="action-row home-actions">
          <Link className="button primary" href="/new">
            <Plus size={17} aria-hidden />
            New page
          </Link>
          <Link className="button" href="/new?mode=upload">
            <Upload size={16} aria-hidden />
            Upload Markdown
          </Link>
          <Link className="button" href="/new?mode=folder">
            <FolderPlus size={16} aria-hidden />
            New section
          </Link>
        </div>
      )}
      {recent.length === 0 && (
        <EmptyLibrary readOnly={readOnly} hasFolders={items.length > 0} />
      )}
      {recent.length > 0 && (
        <section className="recent">
          <h2>Recently updated</h2>
          <ul className="content-list">
            {recent.map(page => (
              <li key={docUrl(page.path)}>
                <Link href={docUrl(page.path)}>
                  <FileText size={17} aria-hidden />
                  <span>
                    <strong>{page.title}</strong>
                    {page.location && <small>{page.location}</small>}
                  </span>
                  <PageDate value={page.updatedAt} />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </section>
  );
}
