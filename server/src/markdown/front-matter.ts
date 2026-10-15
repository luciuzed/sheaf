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

export function readMarkdown(markdown: string): Markdown {
  const source = markdown.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  if (!source.startsWith('---')) return { body: source };

  const lines = source.split('\n');
  if (lines[0].trimEnd() !== '---') return { body: source };

  const end = lines.findIndex((line, index) => index > 0 && line.trimEnd() === '---');
  if (end === -1) return { body: source };

  const header = lines.slice(1, end).join('\n');
  const metadata = parseDocument(header);

  // Keep the entire page visible if the header isn't valid front matter.
  if (metadata.errors.length || !isMap(metadata.contents)) {
    return { body: source };
  }

  const body = lines.slice(end + 1).join('\n');
  const title = metadata.get('title');
  if (typeof title !== 'string' || !title.trim()) return { body };

  return { title: title.trim(), body };
}
