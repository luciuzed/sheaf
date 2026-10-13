import type { TreeItem } from '../../server/src/storage/index.js';

export function docUrl(path: string[]) {
  return '/docs/' + path.map(encodeURIComponent).join('/');
}

export function isOnPath(href: string, active: string) {
  return active === href || active.startsWith(href + '/');
}

export function findItem(items: TreeItem[], path: string[]) {
  let current: TreeItem | undefined;
  for (const part of path) {
    current = items.find(item => encodeURIComponent(item.slug) === part);
    if (!current) current = items.find(item => item.slug === part);
    if (!current) return;

    items = current.kind === 'folder' ? current.children : [];
  }
  return current;
}
