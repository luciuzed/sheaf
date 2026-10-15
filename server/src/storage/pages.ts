import { open, readdir, unlink } from 'node:fs/promises';
import { join } from 'node:path';
import { RequestError } from '../errors.js';
import { writeMarkdown } from '../markdown/front-matter.js';
import { saveMetadata } from './folders.js';
import { isReadOnly, libraryFolder, maxMarkdown, readPage, readSection } from './index.js';
import { slugFor } from './names.js';

type NewPage = {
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

async function writeNewPage(folder: string, slug: string, contents: string, section: { title?: string; order: string[] }) {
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
    await saveMetadata(folder, section.title, [...section.order, slug]);
  } catch (error) {
    await unlink(filename);
    throw error;
  }
}

export async function createPage(root: string, directory: string[], page: NewPage, checkOnly: boolean) {
  const folder = await libraryFolder(root, directory);
  if (!folder) throw new RequestError(404, 'Folder not found.');
  if (await isReadOnly(root)) throw new RequestError(403, 'This library is read-only.');

  const { key, title } = page;
  const contents = writeMarkdown(title, page.markdown);
  if (Buffer.byteLength(contents) > maxMarkdown) {
    throw new RequestError(400, 'Markdown with its title must be 2 MB or smaller.');
  }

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
    await writeNewPage(folder, slug, contents, { title: section.title, order });
  }

  const path = [...directory, slug];
  return { saved, pages: [{ key, title, path }], errors: [], warnings: [], conflicts };
}
