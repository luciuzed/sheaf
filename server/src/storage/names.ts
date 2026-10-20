import { randomBytes } from 'node:crypto';
import { extname } from 'node:path';

const reservedNames = new Set(['con', 'prn', 'aux', 'nul']);

export function isSlug(name: string) {
  if (!name || name.length > 240 || name === 'lost+found') return false;
  if (name.startsWith('.') || name.startsWith('_') || name.startsWith('@')) return false;
  if (name.endsWith('.') || name.endsWith(' ')) return false;

  for (const character of name) {
    const code = character.charCodeAt(0);
    if (code < 32 || code === 127 || '<>:"/\\|?*'.includes(character)) return false;
  }

  // Windows reserves device names even when they have an extension.
  const base = name.split('.')[0].toLowerCase();
  return !reservedNames.has(base) && !/^(com|lpt)[1-9]$/.test(base);
}

export function slugFor(title: string) {
  const normalized = title.normalize('NFKD').replace(/\p{Mark}/gu, '').toLowerCase();
  const words = normalized.split(/[^a-z0-9]+/).filter(word => word.length > 0);
  const slug = words.join('-').slice(0, 60).replace(/-$/, '');
  if (isSlug(slug)) return slug;

  // Titles without Latin letters still need a usable folder name.
  return 'item-' + randomBytes(5).toString('hex');
}

export function slugTitle(slug: string) {
  const words = slug.replace(/[-_]+/g, ' ').trim();
  return words.replace(/\b\w/g, letter => letter.toUpperCase()) || slug;
}

const imageExtensions = ['.png', '.jpg', '.jpeg', '.gif', '.webp', '.svg'];

export function isUploadName(name: string) {
  if (!name || name.length > 240 || name === '.' || name === '..') return false;
  return !/[/\\:\x00-\x1f\x7f]/.test(name);
}

export function isImageUpload(name: string) {
  return isUploadName(name) && imageExtensions.includes(extname(name).toLowerCase());
}

export function isImageName(name: string) {
  return isSlug(name) && isImageUpload(name);
}

export function imageReference(url: string) {
  let name = url.startsWith('./') ? url.slice(2) : url;
  try {
    name = decodeURIComponent(name);
  } catch {
    // A filename can contain a literal percent sign.
  }
  if (isImageUpload(name)) return name;
}
