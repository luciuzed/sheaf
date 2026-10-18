import { open, readdir, unlink } from 'node:fs/promises';
import { join } from 'node:path';
import { RequestError } from '../errors.js';
import { checkImages, type ImageWrite } from '../attachments.js';
import { updateMarkdown, writeMarkdown } from '../markdown/front-matter.js';
import { replaceFile, saveMetadata } from './folders.js';
import { isReadOnly, libraryFolder, maxMarkdown, readPage, readSection } from './index.js';
import type { readSubmission } from '../uploads.js';
import { slugFor } from './names.js';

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

async function writeNewFile(filename: string, contents: string | Buffer) {
  // Another editor could have created the file since we checked the name.
  const file = await open(filename, 'wx');
  try {
    try {
      await file.writeFile(contents);
      await file.sync();
    } finally {
      await file.close();
    }
  } catch (error) {
    await unlink(filename);
    throw error;
  }
}

async function saveWithImages(folder: string, images: ImageWrite[], savePages: () => Promise<void>) {
  const written: ImageWrite[] = [];
  try {
    for (const image of images) {
      if (image.original) await replaceFile(folder, image.name, image.bytes);
      else await writeNewFile(join(folder, image.name), image.bytes);
      written.push(image);
    }
    await savePages();
  } catch (error) {
    for (const image of written.reverse()) {
      if (image.original) await replaceFile(folder, image.name, image.original);
      else await unlink(join(folder, image.name));
    }
    throw error;
  }
}

function checkSize(contents: string) {
  if (Buffer.byteLength(contents) > maxMarkdown) {
    throw new RequestError(400, 'Markdown with its title must be 2 MB or smaller.');
  }
}

type Submission = Awaited<ReturnType<typeof readSubmission>>;
type PageWrite = { slug: string; contents: string; original?: string };

async function saveBatch(root: string, directory: string[], folder: string, writes: PageWrite[]) {
  const section = await readSection(root, directory);
  const order = section.items.map(item => item.slug);
  const saved: PageWrite[] = [];

  try {
    for (const page of writes) {
      if (page.original !== undefined) {
        await replaceFile(folder, page.slug + '.md', page.contents);
      } else {
        await writeNewFile(join(folder, page.slug + '.md'), page.contents);
        order.push(page.slug);
      }
      saved.push(page);
    }
    if (order.length !== section.items.length) await saveMetadata(folder, section.title, order);
  } catch (error) {
    // Undo earlier pages if a later file or the folder order couldn't be saved.
    for (const page of saved.reverse()) {
      const filename = page.slug + '.md';
      if (page.original === undefined) await unlink(join(folder, filename));
      else await replaceFile(folder, filename, page.original);
    }
    throw error;
  }
}

export async function createPages(root: string, submission: Submission) {
  const { directory, drafts, errors, checkOnly } = submission;
  const folder = await libraryFolder(root, directory);
  if (!folder) throw new RequestError(404, 'Folder not found.');
  if (await isReadOnly(root)) throw new RequestError(403, 'This library is read-only.');

  const names = await readdir(folder);
  const taken = new Set(names.map(name => name.toLowerCase().replace(/\.md$/, '')));
  const planned = new Set<string>();
  const pages = [];
  const images = await checkImages(root, directory, folder, drafts, submission.attachments, submission.imageDecisions);
  errors.push(...images.errors);
  const conflicts = [];
  const writes: PageWrite[] = [];

  for (const { key, title, markdown, decision } of drafts) {
    const contents = writeMarkdown(title, markdown);
    if (title.length > 200) errors.push({ file: key, message: 'The title must be 200 characters or fewer.' });
    if (Buffer.byteLength(contents) > maxMarkdown) {
      errors.push({ file: key, message: 'Markdown with its title must be 2 MB or smaller.' });
    }

    let slug = slugFor(title);
    let original;
    if (taken.has(slug)) {
      const blocked = planned.has(slug) || names.some(name => name.toLowerCase() === slug);
      const existing = blocked ? undefined : await readPage(root, [...directory, slug]);
      if (decision === 'keep') {
        slug = nextFreeSlug(slug, taken);
      } else if (decision === 'replace' && existing) {
        original = existing.markdown;
      } else {
        const message = existing ? 'A page already uses this URL.' : 'Choose Keep both to give this page its own URL.';
        conflicts.push({ kind: 'page', key, name: slug, canReplace: !!existing, message });
      }
    }

    planned.add(slug);
    taken.add(slug);
    pages.push({ key, title, path: [...directory, slug] });
    writes.push({ slug, contents, original });
  }

  conflicts.push(...images.conflicts);
  const saved = !checkOnly && !errors.length && !conflicts.length;
  if (saved) {
    await saveWithImages(folder, images.writes, () => saveBatch(root, directory, folder, writes));
  }
  return { saved, pages, errors, warnings: images.warnings, conflicts };
}

async function renamePage(root: string, path: string[], folder: string, slug: string, contents: string) {
  const oldSlug = path[path.length - 1];
  const section = await readSection(root, path.slice(0, -1));
  const previousOrder = section.items.map(item => item.slug);
  const order = previousOrder.map(name => name === oldSlug ? slug : name);

  // Keep the original until both the new page and its position are saved.
  await writeNewFile(join(folder, slug + '.md'), contents);
  try {
    await saveMetadata(folder, section.title, order);
    await unlink(join(folder, oldSlug + '.md'));
  } catch (error) {
    await unlink(join(folder, slug + '.md'));
    await saveMetadata(folder, section.title, previousOrder);
    throw error;
  }
}

export async function editPage(root: string, path: string[], submission: Submission) {
  const previous = await readPage(root, path);
  if (!previous) throw new RequestError(404, 'Page not found.');
  if (await isReadOnly(root)) throw new RequestError(403, 'This library is read-only.');

  const directory = path.slice(0, -1);
  const folder = await libraryFolder(root, directory);
  if (!folder) throw new RequestError(404, 'Folder not found.');

  const { drafts, errors, checkOnly, attachments, imageDecisions } = submission;
  const images = await checkImages(root, directory, folder, drafts, attachments, imageDecisions);
  const { conflicts, warnings } = images;
  errors.push(...images.errors);
  const page = drafts[0];
  if (!page) return { saved: false, pages: [], errors, warnings, conflicts };

  const { key, title } = page;
  const oldSlug = previous.summary.slug;
  const slug = title === previous.summary.title ? oldSlug : slugFor(title);
  const contents = updateMarkdown(previous.markdown, title, page.markdown);
  checkSize(contents);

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

  const saved = !checkOnly && !errors.length && !conflicts.length;
  if (saved) {
    await saveWithImages(folder, images.writes, async () => {
      if (slug === oldSlug) await replaceFile(folder, slug + '.md', contents);
      else await renamePage(root, path, folder, slug, contents);
    });
  }

  const result = { key, title, path: [...directory, slug] };
  return { saved, pages: [result], errors, warnings, conflicts };
}
