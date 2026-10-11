import { constants } from 'node:fs';
import { access, lstat, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { isSlug, slugTitle } from './names.js';

const maxMarkdown = 2 * 1024 * 1024;
const maxDepth = 3;

type LibraryItem = {
  slug: string;
  title: string;
  path: string[];
};

export type PageSummary = LibraryItem & { kind: 'page'; updatedAt: string };
export type Folder = LibraryItem & { kind: 'folder'; children: TreeItem[] };
export type TreeItem = Folder | PageSummary;

export async function isReadOnly(directory: string) {
  try {
    await access(directory, constants.W_OK);
    return false;
  } catch (error) {
    const { code } = error as NodeJS.ErrnoException;
    if (code === 'EACCES' || code === 'EPERM' || code === 'EROFS') return true;
    throw error;
  }
}

export async function readTree(directory: string, parts: string[] = []): Promise<TreeItem[]> {
  const entries = await readdir(directory, { withFileTypes: true });
  const folders = entries.filter(entry => entry.isDirectory());
  const folderNames = new Set(folders.map(folder => folder.name));
  const items: TreeItem[] = [];

  if (parts.length < maxDepth) {
    for (const folder of folders) {
      const slug = folder.name;
      if (!isSlug(slug)) continue;

      const path = [...parts, slug];
      const children = await readTree(join(directory, slug), path);
      items.push({ kind: 'folder', slug, title: slugTitle(slug), path, children });
    }
  }

  for (const entry of entries) {
    if (!entry.isFile() || !entry.name.endsWith('.md')) continue;

    const slug = entry.name.slice(0, -3);
    // A folder and a page with the same name share a URL.
    if (!isSlug(slug) || folderNames.has(slug)) continue;

    const info = await lstat(join(directory, entry.name), { throwIfNoEntry: false });
    if (!info?.isFile() || info.size > maxMarkdown) continue;

    items.push({
      kind: 'page',
      slug,
      title: slugTitle(slug),
      path: [...parts, slug],
      updatedAt: info.mtime.toISOString(),
    });
  }

  return items.sort((a, b) => a.slug.localeCompare(b.slug, 'en'));
}
