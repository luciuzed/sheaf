import { ChevronRight } from 'lucide-react';
import Link from 'next/link';
import type { TreeItem } from '../../server/src/storage/index.js';
import { docUrl } from '../lib/content';

export function Breadcrumbs({ trail }: { trail: TreeItem[] }) {
  const parents = trail.slice(0, -1);
  const current = trail.at(-1);

  return (
    <nav className="breadcrumbs" aria-label="Breadcrumbs">
      <ol>
        <li><Link href="/">Home</Link></li>
        {parents.map(folder => (
          <li key={docUrl(folder.path)}>
            <ChevronRight size={13} aria-hidden />
            <Link href={docUrl(folder.path)}>{folder.title}</Link>
          </li>
        ))}
        <li>
          <ChevronRight size={13} aria-hidden />
          <span aria-current="page">{current?.title}</span>
        </li>
      </ol>
    </nav>
  );
}
