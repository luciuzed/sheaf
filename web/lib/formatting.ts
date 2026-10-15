export type Selection = { start: number; end: number };

function removeMarker(line: string) {
  const space = line.indexOf(' ');
  if (space < 1) return line;

  const marker = line.slice(0, space);
  const rest = line.slice(space + 1).trimStart();
  if (['-', '*', '+'].includes(marker)) {
    return rest.replace(/^\[[ xX]\] +/, '');
  }
  if (marker === '>' || /^\d+[.)]$/.test(marker)) return rest;
  if (['$', '$$', '$$$'].includes(marker) || /^#{1,6}$/.test(marker)) return rest;
  return line;
}

export function formatLines(markdown: string, selection: Selection, marker: string) {
  const start = markdown.slice(0, selection.start).lastIndexOf('\n') + 1;
  let last = selection.end;
  // Selecting through a newline shouldn't change the next paragraph.
  if (last > selection.start && markdown[last - 1] === '\n') last--;
  let end = markdown.indexOf('\n', last);
  if (end === -1) end = markdown.length;

  const original = markdown.slice(start, end);
  const lines = original.split('\n').map((line, index) => {
    const prefix = marker === 'numbered' ? (index + 1) + '. ' : marker;
    return prefix + (removeMarker(line) || 'Text');
  });
  const text = lines.join('\n');
  const cursor = original ? text.length : text.length - 'Text'.length;
  return { start, end, text, cursor };
}

export function codeDelimiter(text: string, minimum: number) {
  let ticks = '`'.repeat(minimum);
  for (const run of text.matchAll(/`+/g)) {
    if (run[0].length >= ticks.length) ticks = run[0] + '`';
  }
  return ticks;
}

export function insertBlock(markdown: string, selection: Selection, block: string) {
  const before = markdown.slice(0, selection.start);
  const after = markdown.slice(selection.end);
  let prefix = '';
  let suffix = '';

  if (before && !before.endsWith('\n\n')) {
    prefix = before.endsWith('\n') ? '\n' : '\n\n';
  }
  if (!after.startsWith('\n\n')) {
    suffix = after.startsWith('\n') ? '\n' : '\n\n';
  }
  return prefix + block + suffix;
}

export function markdownLink(label: string, url: string) {
  const caption = (label.trim() || 'Link').replaceAll('\\', '\\\\').replaceAll('[', '\\[').replaceAll(']', '\\]');
  const address = url.trim().replace(/[ <>\\]/g, character => encodeURIComponent(character));
  return `[${caption}](<${address}>)`;
}
