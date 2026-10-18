import { readdir } from 'node:fs/promises';
import { imageFilename } from './markdown/image-name.js';
import { rewriteImages, type ImageEdit } from './markdown/image-source.js';
import { imageType } from './markdown/images.js';
import { pageImages } from './markdown/renderer.js';
import { imageNames, readImage } from './storage/index.js';
import { imageReference } from './storage/names.js';

export type Problem = { file: string; line?: number; message: string };
export type ImageWrite = { name: string; bytes: Buffer; original?: Buffer };
type Draft = { key: string; markdown: string; offset?: number; removedHeading?: number };
type Attachment = { name: string; bytes: Buffer };
type Choices = Record<string, 'rename' | 'replace'>;

export async function checkImages(
  root: string, directory: string[], folder: string, pages: Draft[],
  files: Map<string, Buffer>, choices: Choices,
) {
  const errors: Problem[] = [];
  const warnings: Problem[] = [];
  const conflicts: { kind: 'image'; key: string; name: string; canReplace: boolean; message: string }[] = [];
  const uploads = new Map<string, Attachment>();
  const targets = new Map<string, string>();
  const writes = new Map<string, ImageWrite>();

  for (const [file, bytes] of files) {
    const key = file.toLowerCase();
    if (uploads.has(key)) {
      errors.push({ file, message: 'Two images have the same name when compared without letter case.' });
    } else if (!await imageType(file, bytes)) {
      errors.push({ file, message: 'Unsupported image or content does not match the file type.' });
    } else {
      uploads.set(key, { name: file, bytes });
    }
  }

  const existing = new Map<string, string>();
  if (pages.some(page => page.markdown.includes('!['))) {
    for (const file of await imageNames(root, directory)) existing.set(file.toLowerCase(), file);
  }
  const taken = new Set<string>();
  if (uploads.size) {
    for (const name of await readdir(folder)) taken.add(name.toLowerCase());
  }

  async function planUpload(upload: Attachment) {
    const { name, bytes } = upload;
    const safe = imageFilename(name, new Set());
    const planned = writes.get(safe);
    if (planned?.bytes.equals(bytes)) return planned.name;

    const stored = existing.get(safe);
    if (stored && !planned) {
      const original = await readImage(root, directory, stored);
      if (original?.equals(bytes)) return stored;
      const choice = choices[name];
      if (!choice || (choice === 'replace' && !original)) {
        conflicts.push({
          kind: 'image', key: name, name: stored, canReplace: !!original,
          message: 'Replacing this image affects every page that uses it.',
        });
        return stored;
      }
      if (choice === 'replace') {
        writes.set(safe, { name: stored, bytes, original });
        return stored;
      }
    }

    const target = imageFilename(name, taken);
    taken.add(target);
    writes.set(target, { name: target, bytes });
    return target;
  }

  async function resolve(name: string) {
    const key = name.toLowerCase();
    const known = targets.get(key);
    if (known) return known;

    const upload = uploads.get(key);
    if (upload) {
      const target = await planUpload(upload);
      targets.set(key, target);
      return target;
    }

    const stored = existing.get(key);
    if (!stored) return;
    const bytes = await readImage(root, directory, stored);
    if (!bytes || !await imageType(stored, bytes)) return;
    targets.set(key, stored);
    return stored;
  }

  for (const page of pages) {
    const edits: ImageEdit[] = [];
    for (const image of pageImages(page.markdown)) {
      let line = image.line + (page.offset ?? 0);
      if (page.removedHeading !== undefined && image.line > page.removedHeading) line++;
      const file = page.key;
      const name = imageReference(image.url);
      if (!name) {
        errors.push({ file, line, message: 'Use a local image filename without a folder or web address: ' + image.url });
        continue;
      }

      const target = await resolve(name);
      if (!target) {
        errors.push({ file, line, message: 'Image not found in the upload or destination folder: ' + name });
      } else if (target !== image.url) {
        if (image.source) edits.push({ source: image.source, filename: target });
        else errors.push({ file, line, message: 'Use ' + target + ' in the image reference.' });
      }
    }
    page.markdown = rewriteImages(page.markdown, edits);
  }

  for (const [key, upload] of uploads) {
    if (!targets.has(key)) warnings.push({ file: upload.name, message: 'No page references this image. It will be skipped.' });
  }
  return { errors, warnings, conflicts, writes: [...writes.values()] };
}
