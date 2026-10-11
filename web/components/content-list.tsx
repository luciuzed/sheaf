import { FileText, FolderOpen } from 'lucide-react';
import Link from 'next/link';
import type { TreeItem } from '../../server/src/storage/index.js';
import { docUrl } from '../lib/content';

export function ContentList({ items }: { items: TreeItem[] }) {
  if (!items.length) {
    return (
      <div className="empty-state">
        <h2>This folder is empty</h2>
        <p>Add Markdown files to the folder and refresh this page.</p>
      </div>
    );
  }

  return (
    <ul className="content-list">
      {items.map(item => {
        const Icon = item.kind === 'folder' ? FolderOpen : FileText;
        return (
          <li key={item.slug}>
            <Link href={docUrl(item.path)}>
              <Icon size={17} aria-hidden />
              {item.title}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
