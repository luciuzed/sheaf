import { randomUUID } from 'node:crypto';
import { lstat, mkdir, readdir, rename, rm, rmdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { RequestError } from '../errors.js';
import { isFolderPath, isReadOnly, libraryFolder, maxMarkdown, readSection } from './index.js';
import { slugFor } from './names.js';

export async function saveMetadata(folder: string, title: string | undefined, order: string[]) {
  const contents = JSON.stringify({ title, order }, null, 2) + '\n';
  if (Buffer.byteLength(contents) > maxMarkdown) {
    throw new RequestError(400, 'The folder metadata is too large.');
  }

  const target = join(folder, '_meta.json');
  try {
    const info = await lstat(target);
    if (!info.isFile() || info.size > maxMarkdown) {
      throw new RequestError(409, 'The existing folder metadata cannot be updated safely.');
    }
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
  }

  await replaceFile(folder, '_meta.json', contents);
}

// Keep the previous file in place until the new contents are ready.
export async function replaceFile(folder: string, name: string, contents: string | Buffer) {
  const temporary = join(folder, '.write-' + randomUUID());
  try {
    await writeFile(temporary, contents, { flag: 'wx', flush: true });
    await rename(temporary, join(folder, name));
  } finally {
    await rm(temporary, { force: true });
  }
}

async function checkName(folder: string, slug: string, previous?: string) {
  const names = await readdir(folder);
  for (const name of names) {
    if (name === previous) continue;
    const lower = name.toLowerCase();
    if (lower === slug || lower === slug + '.md') {
      throw new RequestError(409, 'That name is already in use.');
    }
  }
}

export async function renameFolder(root: string, path: string[], title: string) {
  const oldSlug = path[path.length - 1];
  if (!oldSlug || !isFolderPath(path)) throw new RequestError(400, 'Invalid folder path.');
  if (await isReadOnly(root)) throw new RequestError(403, 'This library is read-only.');

  const parent = path.slice(0, -1);
  const folder = await libraryFolder(root, parent);
  if (!folder) throw new RequestError(404, 'Parent folder not found.');
  const section = await readSection(root, parent);
  const item = section.items.find(entry => entry.slug === oldSlug);
  if (item?.kind !== 'folder') throw new RequestError(404, 'Folder not found.');
  if (item.title === title) return path;

  const slug = slugFor(title);
  const children = item.children.map(child => child.slug);
  const destination = join(folder, slug);
  if (slug === oldSlug) {
    await saveMetadata(destination, title, children);
    return path;
  }

  await checkName(folder, slug, oldSlug);
  const source = join(folder, oldSlug);
  const order = section.items.map(entry => entry === item ? slug : entry.slug);
  await rename(source, destination);
  try {
    await saveMetadata(folder, section.title, order);
    try {
      await saveMetadata(destination, title, children);
    } catch (error) {
      await saveMetadata(folder, section.title, section.items.map(entry => entry.slug));
      throw error;
    }
  } catch (error) {
    await rename(destination, source);
    throw error;
  }
  return [...parent, slug];
}

export async function createFolder(root: string, parent: string[], title: string) {
  const slug = slugFor(title);
  const path = [...parent, slug];
  if (!isFolderPath(path)) throw new RequestError(400, 'Choose a valid parent folder.');
  if (await isReadOnly(root)) throw new RequestError(403, 'This library is read-only.');

  const folder = await libraryFolder(root, parent);
  if (!folder) throw new RequestError(404, 'Parent folder not found.');
  await checkName(folder, slug);

  const section = await readSection(root, parent);
  const order = section.items.map(item => item.slug);
  order.push(slug);

  const destination = join(folder, slug);
  await mkdir(destination);
  let saved = false;
  try {
    await saveMetadata(destination, title, []);
    saved = true;
    await saveMetadata(folder, section.title, order);
  } catch (error) {
    if (saved) await rm(join(destination, '_meta.json'), { force: true });
    await rmdir(destination);
    throw error;
  }

  return path;
}
