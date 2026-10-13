import { FileText } from 'lucide-react';
import Link from 'next/link';
import { PageDate } from '../components/page-date';
import { docUrl, recentPages } from '../lib/content';
import { getLibrary } from '../lib/server-api';

export default async function Home() {
  const { items } = await getLibrary();
  const recent = recentPages(items);

  return (
    <section>
      <h1>Documentation</h1>
      {recent.length === 0 && (
        <div className="empty-state">
          <h2>No Markdown pages yet</h2>
          <p>Add Markdown files to the folder and refresh this page.</p>
        </div>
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
