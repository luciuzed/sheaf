import { open, readdir, unlink } from 'node:fs/promises';
import { join } from 'node:path';
import { RequestError } from '../errors.js';
import { updateMarkdown, writeMarkdown } from '../markdown/front-matter.js';
import { replaceFile, saveMetadata } from './folders.js';
import { isReadOnly, libraryFolder, maxMarkdown, readPage, readSection } from './index.js';
import { slugFor } from './names.js';

type PageInput = {
  key: string;
  title: string;
  markdown: string;
  decision?: 'keep';
};

function nextFreeSlug(base: string, taken: Set<string>) {
  let slug = base;
  let number = 2;
  while (taken.has(slug)) {
    const suffix = '-' + number;
    slug = base.slice(0, 60 - suffix.length) + suffix;
    number++;
  }
  return slug;
}

type Section = { title?: string; order: string[] };

async function writeNewPage(folder: string, slug: string, contents: string, section: Section) {
  const filename = join(folder, slug + '.md');

  // Another editor could have created the file since we checked the name.
  const file = await open(filename, 'wx');
  try {
    try {
      await file.writeFile(contents);
      await file.sync();
    } finally {
      await file.close();
    }
    await saveMetadata(folder, section.title, section.order);
  } catch (error) {
    await unlink(filename);
    throw error;
  }
}

function checkSize(contents: string) {
  if (Buffer.byteLength(contents) > maxMarkdown) {
    throw new RequestError(400, 'Markdown with its title must be 2 MB or smaller.');
  }
}

export async function createPage(root: string, directory: string[], page: PageInput, checkOnly: boolean) {
  const folder = await libraryFolder(root, directory);
  if (!folder) throw new RequestError(404, 'Folder not found.');
  if (await isReadOnly(root)) throw new RequestError(403, 'This library is read-only.');

  const { key, title } = page;
  const contents = writeMarkdown(title, page.markdown);
  checkSize(contents);

  const names = await readdir(folder);
  const taken = new Set(names.map(name => name.toLowerCase().replace(/\.md$/, '')));
  const base = slugFor(title);
  const conflicts = [];
  let slug = base;

  if (page.decision === 'keep') {
    slug = nextFreeSlug(base, taken);
  } else if (taken.has(base)) {
    const existing = await readPage(root, [...directory, base]);
    const canReplace = !!existing && !names.some(name => name.toLowerCase() === base);
    const message = canReplace ? 'A page already uses this URL.' : 'That name is already in use.';
    conflicts.push({ kind: 'page', key, name: base, canReplace, message });
  }

  const saved = !checkOnly && conflicts.length === 0;
  if (saved) {
    const section = await readSection(root, directory);
    const order = section.items.map(item => item.slug);
    order.push(slug);
    await writeNewPage(folder, slug, contents, { title: section.title, order });
  }

  const path = [...directory, slug];
  return { saved, pages: [{ key, title, path }], errors: [], warnings: [], conflicts };
}

async function renamePage(root: string, path: string[], folder: string, slug: string, contents: string) {
  const oldSlug = path[path.length - 1];
  const section = await readSection(root, path.slice(0, -1));
  const previousOrder = section.items.map(item => item.slug);
  const order = previousOrder.map(name => name === oldSlug ? slug : name);

  // Keep the original until both the new page and its position are saved.
  await writeNewPage(folder, slug, contents, { title: section.title, order });
  try {
    await unlink(join(folder, oldSlug + '.md'));
  } catch (error) {
    await unlink(join(folder, slug + '.md'));
    await saveMetadata(folder, section.title, previousOrder);
    throw error;
  }
}

export async function editPage(root: string, path: string[], page: PageInput, checkOnly: boolean) {
  const previous = await readPage(root, path);
  if (!previous) throw new RequestError(404, 'Page not found.');
  if (await isReadOnly(root)) throw new RequestError(403, 'This library is read-only.');

  const directory = path.slice(0, -1);
  const folder = await libraryFolder(root, directory);
  if (!folder) throw new RequestError(404, 'Folder not found.');

  const { key, title } = page;
  const oldSlug = previous.summary.slug;
  const slug = title === previous.summary.title ? oldSlug : slugFor(title);
  const contents = updateMarkdown(previous.markdown, title, page.markdown);
  checkSize(contents);

  const errors = [];
  if (slug !== oldSlug) {
    const names = await readdir(folder);
    for (const name of names) {
      const lower = name.toLowerCase();
      if (lower === slug || lower === slug + '.md') {
        errors.push({ file: key, message: 'That title already uses an existing page or folder URL.' });
        break;
      }
    }
  }

  const saved = !checkOnly && errors.length === 0;
  if (saved) {
    if (slug === oldSlug) {
      await replaceFile(folder, slug + '.md', contents);
    } else {
      await renamePage(root, path, folder, slug, contents);
    }
  }

  const result = { key, title, path: [...directory, slug] };
  return { saved, pages: [result], errors, warnings: [], conflicts: [] };
}
