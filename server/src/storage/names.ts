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

export function slugTitle(slug: string) {
  const words = slug.replace(/[-_]+/g, ' ').trim();
  return words.replace(/\b\w/g, letter => letter.toUpperCase()) || slug;
}

const imageExtensions = ['.png', '.jpg', '.jpeg', '.gif', '.webp', '.svg'];

export function isImageName(name: string) {
  return isSlug(name) && imageExtensions.includes(extname(name).toLowerCase());
}

export function imageReference(url: string) {
  const local = url.startsWith('./') ? url.slice(2) : url;
  try {
    const name = decodeURIComponent(local);
    if (isImageName(name)) return name;
  } catch {
    return undefined;
  }
}
