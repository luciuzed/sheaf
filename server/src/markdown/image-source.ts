import type { Definition, Image, ImageReference, Nodes } from 'mdast';
import { fromMarkdown } from 'mdast-util-from-markdown';
import { gfmFromMarkdown } from 'mdast-util-gfm';
import { gfm } from 'micromark-extension-gfm';
import type { Token } from 'markdown-it';

type Source = { start: number; end: number; line: number; alt: string; title?: string | null };
type Reference = { url: string; line: number; source?: Source };

function sourceLines(body: string, normalize: (url: string) => string) {
  const document = fromMarkdown(body, {
    extensions: [gfm(), { disable: { null: ['htmlFlow', 'htmlText', 'setextUnderline'] } }],
    mdastExtensions: [gfmFromMarkdown()],
  });
  const definitions = new Map<string, Definition>();
  const images: (Image | ImageReference)[] = [];

  function visit(node: Nodes) {
    if (node.type === 'definition' && !definitions.has(node.identifier)) {
      definitions.set(node.identifier, node);
    }
    if (node.type === 'image' || node.type === 'imageReference') images.push(node);
    if ('children' in node) {
      for (const child of node.children) visit(child);
    }
  }
  visit(document);

  const lines = new Map<string, Source[]>();
  for (const image of images) {
    const target = image.type === 'image' ? image : definitions.get(image.identifier);
    const start = image.position?.start;
    const end = image.position?.end;
    if (!target || start?.offset === undefined || end?.offset === undefined) continue;
    const key = normalize(target.url);
    const matches = lines.get(key) ?? [];
    matches.push({ start: start.offset, end: end.offset, line: start.line, alt: image.alt ?? '', title: target.title });
    lines.set(key, matches);
  }
  return lines;
}

// The renderer decides what counts as an image. The source parser locates it within a paragraph.
export function imageLocations(body: string, tokens: Token[], normalize: (url: string) => string) {
  const references: Reference[] = [];
  let lines: Map<string, Source[]> | undefined;
  let row: Token['map'] = null;

  function collect(children: Token[], start: number, end: number) {
    for (const token of children) {
      if (token.type !== 'image') {
        if (token.children) collect(token.children, start, end);
        continue;
      }
      const url = String(token.attrGet('src') ?? '');
      lines ??= sourceLines(body, normalize);
      const matches = lines.get(url);
      while (matches?.length && matches[0].line <= start) matches.shift();
      let source;
      if (matches?.length && matches[0].line <= end) source = matches.shift();
      references.push({ url, line: source?.line ?? start + 1, source });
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

export type ImageEdit = { source: Source; filename: string };

function escapeText(value: string) {
  return value.replace(/[\\[\]"]/g, '\\$&').replace(/\s*\n\s*/g, ' ');
}

export function rewriteImages(body: string, edits: ImageEdit[]) {
  // Work backwards so each position still points into the original Markdown.
  for (const { source, filename } of edits.reverse()) {
    const title = source.title ? ' "' + escapeText(source.title) + '"' : '';
    const link = '![' + escapeText(source.alt) + '](<' + encodeURIComponent(filename) + '>' + title + ')';
    body = body.slice(0, source.start) + link + body.slice(source.end);
  }
  return body;
}
