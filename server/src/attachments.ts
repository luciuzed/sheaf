import { imageType } from './markdown/images.js';
import { pageImages } from './markdown/renderer.js';
import { imageNames, readImage } from './storage/index.js';
import { imageReference } from './storage/names.js';

export type Problem = { file: string; line?: number; message: string };
type Draft = { key: string; markdown: string; offset?: number; removedHeading?: number };

export async function checkImages(root: string, directory: string[], pages: Draft[], files = new Map<string, Buffer>()) {
  const errors: Problem[] = [];
  const warnings: Problem[] = [];
  const uploads = new Map<string, string>();
  const used = new Set<string>();
  const pendingImages: string[] = [];

  for (const [file, bytes] of files) {
    const key = file.toLowerCase();
    if (uploads.has(key)) {
      errors.push({ file, message: 'Two images have the same name when compared without letter case.' });
    } else if (!await imageType(file, bytes)) {
      errors.push({ file, message: 'Unsupported image or content does not match the file type.' });
    } else {
      uploads.set(key, file);
    }
  }

  const existing = new Map<string, string>();
  const valid = new Set<string>();
  if (pages.some(page => page.markdown.includes('!['))) {
    for (const file of await imageNames(root, directory)) existing.set(file.toLowerCase(), file);
  }

  for (const page of pages) {
    for (const image of pageImages(page.markdown)) {
      let line = image.line + (page.offset ?? 0);
      if (page.removedHeading !== undefined && image.line > page.removedHeading) line++;
      const file = page.key;
      const name = imageReference(image.url);
      if (!name) {
        errors.push({ file, line, message: 'Use a local image filename without a folder or web address: ' + image.url });
        continue;
      }

      const key = name.toLowerCase();
      if (valid.has(key)) continue;
      const stored = existing.get(key);
      const bytes = stored && await readImage(root, directory, stored);
      const upload = uploads.get(key);
      if (upload) {
        used.add(upload);
        if (!bytes || !bytes.equals(files.get(upload)!)) pendingImages.push(upload);
      } else if (!bytes || !await imageType(name, bytes)) {
        errors.push({ file, line, message: 'Image not found in the upload or destination folder: ' + name });
        continue;
      }
      valid.add(key);
    }
  }

  for (const file of uploads.values()) {
    if (!used.has(file)) warnings.push({ file, message: 'No page references this image. It will be skipped.' });
  }
  return { errors, warnings, pendingImages };
}
