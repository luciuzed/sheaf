import { extname } from 'node:path';
import { fileTypeFromBuffer } from 'file-type';
import { SaxesParser } from 'saxes';
import { isImageUpload } from '../storage/names.js';

function isSvg(bytes: Buffer) {
  const parser = new SaxesParser({ xmlns: true });
  let firstTag = true;
  let svg = false;
  let hasDoctype = false;

  parser.on('opentag', tag => {
    if (!firstTag) return;
    firstTag = false;
    svg = tag.local === 'svg' && tag.uri === 'http://www.w3.org/2000/svg';
  });
  parser.on('doctype', () => {
    hasDoctype = true;
  });

  try {
    const source = new TextDecoder('utf8', { fatal: true }).decode(bytes);
    parser.write(source).close();
    return svg && !hasDoctype;
  } catch {
    return false;
  }
}

export async function imageType(name: string, bytes: Buffer) {
  if (!isImageUpload(name)) return;
  const extension = extname(name).slice(1).toLowerCase();
  if (extension === 'svg') {
    if (isSvg(bytes)) return 'image/svg+xml';
    return;
  }

  const expected = extension === 'jpeg' ? 'jpg' : extension;
  try {
    const image = await fileTypeFromBuffer(bytes);
    if (image?.ext === expected) return image.mime;
  } catch {
    return undefined;
  }
}
