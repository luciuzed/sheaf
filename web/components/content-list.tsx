import { FileText, FolderOpen } from 'lucide-react';
import Link from 'next/link';
import type { TreeItem } from '../../server/src/storage/index.js';
import { docUrl } from '../lib/content';

export function ContentList({ items, readOnly }: { items: TreeItem[]; readOnly: boolean }) {
  if (!items.length) {
    let message = 'Write a page or upload Markdown to add content here.';
    if (readOnly) message = 'Add Markdown files on the host and refresh.';
    return (
      <div className="empty-state">
        <h2>This folder is empty</h2>
        <p>{message}</p>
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
              <span>{item.title}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
