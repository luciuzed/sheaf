type Part = { text: string; match: boolean };

const width = 155;

function escapePattern(text: string) {
  let escaped = '';
  for (const character of text) {
    if ('\\.*+?^$()[]{}|'.includes(character)) escaped += '\\';
    escaped += character;
  }
  return escaped;
}

export function snippet(source: string, query: string, terms: string[]) {
  const text = source.replace(/\s+/g, ' ').trim();
  const words = new Set([query, ...terms.slice(0, 32)]);
  const patterns = [...words]
    .filter(word => word.length > 0 && word.length <= width)
    .sort((a, b) => b.length - a.length)
    .map(escapePattern);

  const parts: Part[] = [];
  const pattern = patterns.length ? new RegExp(patterns.join('|'), 'giu') : undefined;
  const first = pattern && text.matchAll(pattern).next().value;
  const position = first?.index ?? 0;
  const start = Math.max(0, position - 45);
  const end = Math.max(start + width, position + (first?.[0].length ?? 0));
  const excerpt = text.slice(start, end);

  if (start > 0) parts.push({ text: '…', match: false });
  let cursor = 0;
  if (pattern) {
    for (const match of excerpt.matchAll(pattern)) {
      if (match.index > cursor) {
        parts.push({ text: excerpt.slice(cursor, match.index), match: false });
      }
      parts.push({ text: match[0], match: true });
      cursor = match.index + match[0].length;
    }
  }

  let rest = excerpt.slice(cursor);
  if (end < text.length) rest += '…';
  if (rest) parts.push({ text: rest, match: false });
  return parts;
}
