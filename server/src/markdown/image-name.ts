export function imageFilename(name: string, taken: Set<string>) {
  const dot = name.lastIndexOf('.');
  const extension = name.slice(dot).toLowerCase();
  const normalized = name.slice(0, dot).normalize('NFKD').toLowerCase();
  const plain = normalized.replace(/\p{Mark}/gu, '').replace(/[^a-z0-9_-]+/g, '-');
  let base = plain.replace(/^[-_]+|[-_]+$/g, '').slice(0, 100) || 'image';
  if (/^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/.test(base)) base = 'image-' + base;

  let filename = base + extension;
  let number = 2;
  while (taken.has(filename)) {
    filename = base + '-' + number + extension;
    number++;
  }
  return filename;
}
