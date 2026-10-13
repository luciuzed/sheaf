import type { PageSummary, TreeItem } from '../../server/src/storage/index.js';

export function docUrl(path: string[]) {
  return '/docs/' + path.map(encodeURIComponent).join('/');
}

export function isOnPath(href: string, active: string) {
  return active === href || active.startsWith(href + '/');
}

export function findTrail(items: TreeItem[], path: string[]) {
  const trail: TreeItem[] = [];

  for (const part of path) {
    let current = items.find(item => encodeURIComponent(item.slug) === part);
    if (!current) current = items.find(item => item.slug === part);
    if (!current) return [];

    trail.push(current);
    items = current.kind === 'folder' ? current.children : [];
  }
  return trail;
}

export function recentPages(items: TreeItem[]) {
  const pages: (PageSummary & { location: string })[] = [];

  function collect(entries: TreeItem[], folders: string[]) {
    for (const item of entries) {
      if (item.kind === 'folder') {
        collect(item.children, [...folders, item.title]);
      } else {
        pages.push({ ...item, location: folders.join(' / ') });
      }
    }
  }

  collect(items, []);
  pages.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  return pages.slice(0, 8);
}
