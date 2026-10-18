import { constants } from 'node:fs';
import { access, lstat, open, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { readMarkdown } from '../markdown/front-matter.js';
import { isImageName, isSlug, slugTitle } from './names.js';

export const maxMarkdown = 2 * 1024 * 1024;
export const maxImage = 10 * 1024 * 1024;
const maxDepth = 3;

type LibraryItem = {
  slug: string;
  title: string;
  path: string[];
};

export type PageSummary = LibraryItem & { kind: 'page'; updatedAt: string };
export type Folder = LibraryItem & { kind: 'folder'; children: TreeItem[] };
export type TreeItem = Folder | PageSummary;

export function isFolderPath(parts: string[]) {
  return parts.length <= maxDepth && parts.every(isSlug);
}

export function isPagePath(parts: string[]) {
  return parts.length > 0 && parts.length <= maxDepth + 1 && parts.every(isSlug);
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

export async function libraryFolder(directory: string, parts: string[]) {
  if (!isFolderPath(parts)) return;
  const root = await lstat(directory);
  if (!root.isDirectory()) return;

  let folder = directory;
  for (const name of parts) {
    folder = join(folder, name);
    const info = await lstat(folder);
    if (!info.isDirectory()) return;
  }

  return folder;
}

async function openFile(filename: string, limit: number) {
  const info = await lstat(filename);
  if (!info.isFile() || info.size > limit) return;

  const noFollow = process.platform === 'win32' ? 0 : constants.O_NOFOLLOW;
  const file = await open(filename, constants.O_RDONLY | noFollow);
  try {
    // The file may have been replaced between checking the path and opening it.
    const current = await file.stat();
    if (current.dev !== info.dev || current.ino !== info.ino) return;
    if (current.size > limit) return;

    const buffer = Buffer.alloc(current.size + 1);
    const { bytesRead } = await file.read(buffer);
    if (bytesRead !== current.size) return;

    return { bytes: buffer.subarray(0, bytesRead), modified: current.mtime };
  } finally {
    await file.close();
  }
}

async function readFile(root: string, parts: string[], name: string, limit: number) {
  try {
    const folder = await libraryFolder(root, parts);
    if (!folder) return;
    return await openFile(join(folder, name), limit);
  } catch (error) {
    const { code } = error as NodeJS.ErrnoException;
    if (code === 'ENOENT' || code === 'ENOTDIR' || code === 'ELOOP') return;
    throw error;
  }
}

export async function readPage(root: string, parts: string[]) {
  if (!isPagePath(parts)) return;

  const slug = parts[parts.length - 1];
  const file = await readFile(root, parts.slice(0, -1), slug + '.md', maxMarkdown);
  if (!file) return;

  const markdown = file.bytes.toString('utf8');
  const { title, body } = readMarkdown(markdown);
  const summary = pageSummary(parts, file.modified, title);
  return { summary, markdown, body };
}

export async function readImage(root: string, parts: string[], name: string) {
  if (!isImageName(name)) return;
  const file = await readFile(root, parts, name, maxImage);
  return file?.bytes;
}

export async function imageNames(root: string, parts: string[]) {
  const folder = await libraryFolder(root, parts);
  if (!folder) return [];

  const entries = await readdir(folder, { withFileTypes: true });
  const names = [];
  for (const entry of entries) {
    if (entry.isFile() && isImageName(entry.name)) names.push(entry.name);
  }
  return names.sort();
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

type FolderMetadata = { title?: string; order: string[] };

async function readMetadata(root: string, parts: string[]): Promise<FolderMetadata> {
  const file = await readFile(root, parts, '_meta.json', maxMarkdown);
  if (!file) return { order: [] };

  let data;
  try {
    data = JSON.parse(file.bytes.toString('utf8'));
  } catch {
    // A broken metadata file shouldn't hide the pages in this folder.
    return { order: [] };
  }

  const title = typeof data?.title === 'string' ? data.title : undefined;
  const order = new Set<string>();
  if (Array.isArray(data?.order)) {
    for (const slug of data.order) {
      if (typeof slug === 'string' && isSlug(slug)) order.add(slug);
    }
  }
  return { title, order: [...order] };
}

type Section = { title?: string; items: TreeItem[] };
type PageReader = (page: PageSummary, body: string) => void;

export async function readSection(root: string, parts: string[], onPage?: PageReader): Promise<Section> {
  const directory = await libraryFolder(root, parts);
  if (!directory) return { items: [] };
  const { title, order } = await readMetadata(root, parts);
  const entries = await readdir(directory, { withFileTypes: true });
  const folders = entries.filter(entry => entry.isDirectory());
  const folderNames = new Set(folders.map(folder => folder.name));
  const items: TreeItem[] = [];

  if (parts.length < maxDepth) {
    for (const folder of folders) {
      const slug = folder.name;
      if (!isSlug(slug)) continue;

      const path = [...parts, slug];
      const section = await readSection(root, path, onPage);
      const title = section.title ?? slugTitle(slug);
      items.push({ kind: 'folder', slug, title, path, children: section.items });
    }
  }

  for (const entry of entries) {
    if (!entry.isFile() || !entry.name.endsWith('.md')) continue;

    const slug = entry.name.slice(0, -3);
    // A folder and a page with the same name share a URL.
    if (!isSlug(slug) || folderNames.has(slug)) continue;

    const page = await readPage(root, [...parts, slug]);
    if (!page) continue;
    items.push(page.summary);
    onPage?.(page.summary, page.body);
  }

  const positions = new Map(order.map((slug, index) => [slug, index]));
  items.sort((a, b) => {
    const first = positions.get(a.slug) ?? order.length;
    const second = positions.get(b.slug) ?? order.length;
    if (first !== second) return first - second;
    return a.slug.localeCompare(b.slug, 'en');
  });
  return { title, items };
}

export async function readTree(root: string, onPage?: PageReader) {
  const section = await readSection(root, [], onPage);
  return section.items;
}
