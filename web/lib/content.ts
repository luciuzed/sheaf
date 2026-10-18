import type { PageSummary, TreeItem } from '../../server/src/storage/index.js';

export function docUrl(path: string[], anchor?: string) {
  const url = '/docs/' + path.map(encodeURIComponent).join('/');
  if (!anchor) return url;
  return url + '#' + encodeURIComponent(anchor);
}

export function isOnPath(href: string, active: string) {
  return active === href || active.startsWith(href + '/');
}

export type FolderOption = { path: string[]; label: string };

export function folderOptions(items: TreeItem[], parents: string[] = []): FolderOption[] {
  const options: FolderOption[] = [];
  for (const item of items) {
    if (item.kind !== 'folder') continue;
    const titles = [...parents, item.title];
    options.push({ path: item.path, label: titles.join(' / ') });
    options.push(...folderOptions(item.children, titles));
  }
  return options;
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
