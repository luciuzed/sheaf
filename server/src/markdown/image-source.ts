import type { Image, ImageReference, Nodes } from 'mdast';
import { fromMarkdown } from 'mdast-util-from-markdown';
import { gfmFromMarkdown } from 'mdast-util-gfm';
import { gfm } from 'micromark-extension-gfm';
import type { Token } from 'markdown-it';

type Reference = { url: string; line: number };

function sourceLines(body: string, normalize: (url: string) => string) {
  const document = fromMarkdown(body, {
    extensions: [gfm(), { disable: { null: ['htmlFlow', 'htmlText', 'setextUnderline'] } }],
    mdastExtensions: [gfmFromMarkdown()],
  });
  const definitions = new Map<string, string>();
  const images: (Image | ImageReference)[] = [];

  function visit(node: Nodes) {
    if (node.type === 'definition' && !definitions.has(node.identifier)) {
      definitions.set(node.identifier, node.url);
    }
    if (node.type === 'image' || node.type === 'imageReference') images.push(node);
    if ('children' in node) {
      for (const child of node.children) visit(child);
    }
  }
  visit(document);

  const lines = new Map<string, number[]>();
  for (const image of images) {
    const url = image.type === 'image' ? image.url : definitions.get(image.identifier);
    if (url === undefined || !image.position) continue;
    const key = normalize(url);
    const matches = lines.get(key) ?? [];
    matches.push(image.position.start.line);
    lines.set(key, matches);
  }
  return lines;
}

// The renderer decides what counts as an image. The source parser locates it within a paragraph.
export function imageLocations(body: string, tokens: Token[], normalize: (url: string) => string) {
  const references: Reference[] = [];
  let lines: Map<string, number[]> | undefined;
  let row: Token['map'] = null;

  function collect(children: Token[], start: number, end: number) {
    for (const token of children) {
      if (token.type !== 'image') {
        if (token.children) collect(token.children, start, end);
        continue;
      }
      const url = String(token.attrGet('src') ?? '');
      let line = start + 1;
      if (end > line) {
        lines ??= sourceLines(body, normalize);
        const matches = lines.get(url);
        while (matches?.length && matches[0] <= start) matches.shift();
        if (matches?.length && matches[0] <= end) line = matches.shift()!;
      }
      references.push({ url, line });
    }
  }

  for (const token of tokens) {
    if (token.type === 'tr_open') row = token.map;
    if (token.type === 'tr_close') row = null;
    if (token.type !== 'inline' || !token.children) continue;
    const [start, end] = token.map ?? row ?? [0, Infinity];
    collect(token.children, start, end);
  }
  return references;
}
