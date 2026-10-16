import { randomUUID } from 'node:crypto';
import { lstat, mkdir, rename, rmdir } from 'node:fs/promises';
import { join } from 'node:path';
import { RequestError } from '../errors.js';
import { referencedImages } from '../markdown/renderer.js';
import { saveMetadata } from './folders.js';
import {
  imageNames, isFolderPath, isPagePath, isReadOnly, libraryFolder, readPage, readSection, type TreeItem,
} from './index.js';

async function trashFolder(root: string) {
  const trash = join(root, '.trash');
  try {
    await mkdir(trash);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
    const info = await lstat(trash);
    if (!info.isDirectory()) throw new RequestError(409, 'Cannot use the trash folder.');
  }

  const date = new Date().toISOString().replaceAll(':', '-');
  const folder = join(trash, date + '-' + randomUUID().slice(0, 8));
  await mkdir(folder);
  return folder;
}

async function pageFiles(root: string, path: string[], siblings: TreeItem[]) {
  const page = await readPage(root, path);
  if (!page) throw new RequestError(404, 'Page not found.');

  const files = [page.summary.slug + '.md'];
  const images = referencedImages(page.body);
  for (const item of siblings) {
    if (!images.size) break;
    if (item.kind !== 'page' || item.slug === page.summary.slug) continue;
    const sibling = await readPage(root, item.path);
    if (!sibling) return files;
    for (const name of referencedImages(sibling.body)) images.delete(name);
  }

  if (images.size) {
    const names = await imageNames(root, path.slice(0, -1));
    for (const name of names) {
      if (images.has(name.toLowerCase())) files.push(name);
    }
  }
  return files;
}

export async function moveToTrash(root: string, path: string[], kind: 'page' | 'folder') {
  const valid = kind === 'page' ? isPagePath(path) : isFolderPath(path);
  if (!valid || !path.length) throw new RequestError(400, 'Invalid path.');
  if (await isReadOnly(root)) throw new RequestError(403, 'This library is read-only.');

  const parent = path.slice(0, -1);
  const folder = await libraryFolder(root, parent);
  if (!folder) throw new RequestError(404, 'Parent folder not found.');
  const section = await readSection(root, parent);
  const slug = path[path.length - 1];
  const item = section.items.find(entry => entry.slug === slug);
  if (item?.kind !== kind) throw new RequestError(404, 'Item not found.');

  let files = [slug];
  if (kind === 'page') files = await pageFiles(root, path, section.items);
  const order = section.items.filter(entry => entry !== item).map(entry => entry.slug);
  const trash = await trashFolder(root);
  const moved = [];
  try {
    for (const name of files) {
      await rename(join(folder, name), join(trash, name));
      moved.push(name);
    }
    await saveMetadata(folder, section.title, order);
  } catch (error) {
    for (const name of moved) await rename(join(trash, name), join(folder, name));
    await rmdir(trash);
    throw error;
  }
}
