import { isMap, parseDocument, stringify } from 'yaml';

type Markdown = {
  title?: string;
  body: string;
};

export function writeMarkdown(title: string, body: string) {
  const metadata = stringify({ title }, { lineWidth: 0 });
  const normalized = body.replace(/\r\n?/g, '\n');
  const content = normalized.replace(/^(?:[ \t]*\n)+/, '');
  return `---\n${metadata}---\n\n${content}`;
}

function normalize(markdown: string) {
  return markdown.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
}

function frontMatter(source: string) {
  if (!source.startsWith('---')) return;

  const lines = source.split('\n');
  if (lines[0].trimEnd() !== '---') return;

  const end = lines.findIndex((line, index) => index > 0 && line.trimEnd() === '---');
  if (end === -1) return;

  const header = lines.slice(1, end).join('\n');
  const metadata = parseDocument(header);

  // Keep the entire page visible if the header isn't valid front matter.
  if (metadata.errors.length || !isMap(metadata.contents)) return;

  const body = lines.slice(end + 1).join('\n');
  return { metadata, body };
}

export function readMarkdown(markdown: string): Markdown {
  const source = normalize(markdown);
  const parsed = frontMatter(source);
  if (!parsed) return { body: source };

  const { body, metadata } = parsed;
  const title = metadata.get('title');
  if (typeof title !== 'string' || !title.trim()) return { body };

  return { title: title.trim(), body };
}

export function updateMarkdown(original: string, title: string, body: string) {
  const source = normalize(original);
  const parsed = frontMatter(source);
  if (!parsed) return writeMarkdown(title, body);

  const { metadata } = parsed;
  const previous = metadata.get('title');
  const content = body.replace(/\r\n?/g, '\n');

  // Leave comments and formatting alone when only the body changed.
  if (typeof previous === 'string' && previous.trim() === title) {
    const header = source.slice(0, source.length - parsed.body.length);
    return header.trimEnd() + '\n' + content;
  }

  metadata.set('title', title);
  return '---\n' + metadata.toString({ lineWidth: 0 }) + '---\n' + content;
}
