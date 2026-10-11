import { constants } from 'node:fs';
import { access, lstat, open, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { readMarkdown } from '../markdown/front-matter.js';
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

export function isPagePath(parts: string[]) {
  const folderCount = parts.length - 1;
  return folderCount >= 0 && folderCount <= maxDepth && parts.every(isSlug);
}

function pageSummary(path: string[], modified: Date, title?: string): PageSummary {
  const slug = path[path.length - 1];
  return {
    kind: 'page',
    slug,
    title: title ?? slugTitle(slug),
    path,
    updatedAt: modified.toISOString(),
  };
}

async function openPage(directory: string, parts: string[]) {
  const root = await lstat(directory);
  if (!root.isDirectory()) return;

  let folder = directory;
  for (const name of parts.slice(0, -1)) {
    folder = join(folder, name);
    const info = await lstat(folder);
    if (!info.isDirectory()) return;
  }

  const slug = parts[parts.length - 1];
  const filename = join(folder, slug + '.md');
  const info = await lstat(filename);
  if (!info.isFile() || info.size > maxMarkdown) return;

  const noFollow = process.platform === 'win32' ? 0 : constants.O_NOFOLLOW;
  const file = await open(filename, constants.O_RDONLY | noFollow);
  try {
    // The file may have been replaced between checking the path and opening it.
    const current = await file.stat();
    if (current.dev !== info.dev || current.ino !== info.ino) return;
    if (current.size > maxMarkdown) return;

    const buffer = Buffer.alloc(current.size + 1);
    const { bytesRead } = await file.read(buffer);
    if (bytesRead !== current.size) return;

    const markdown = buffer.toString('utf8', 0, bytesRead);
    const { title, body } = readMarkdown(markdown);
    const summary = pageSummary(parts, current.mtime, title);
    return { summary, markdown, body };
  } finally {
    await file.close();
  }
}

export async function readPage(directory: string, parts: string[]) {
  if (!isPagePath(parts)) return;

  try {
    return await openPage(directory, parts);
  } catch (error) {
    const { code } = error as NodeJS.ErrnoException;
    if (code === 'ENOENT' || code === 'ENOTDIR' || code === 'ELOOP') return;
    throw error;
  }
}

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

export async function readTree(root: string, parts: string[] = []): Promise<TreeItem[]> {
  const directory = join(root, ...parts);
  const entries = await readdir(directory, { withFileTypes: true });
  const folders = entries.filter(entry => entry.isDirectory());
  const folderNames = new Set(folders.map(folder => folder.name));
  const items: TreeItem[] = [];

  if (parts.length < maxDepth) {
    for (const folder of folders) {
      const slug = folder.name;
      if (!isSlug(slug)) continue;

      const path = [...parts, slug];
      const children = await readTree(root, path);
      items.push({ kind: 'folder', slug, title: slugTitle(slug), path, children });
    }
  }

  for (const entry of entries) {
    if (!entry.isFile() || !entry.name.endsWith('.md')) continue;

    const slug = entry.name.slice(0, -3);
    // A folder and a page with the same name share a URL.
    if (!isSlug(slug) || folderNames.has(slug)) continue;

    const page = await readPage(root, [...parts, slug]);
    if (page) items.push(page.summary);
  }

  return items.sort((a, b) => a.slug.localeCompare(b.slug, 'en'));
}
