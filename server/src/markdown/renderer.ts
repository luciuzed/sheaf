import MarkdownIt, { type Token } from 'markdown-it';
import taskLists from 'markdown-it-task-lists';
import { addFormatting } from './formatting.js';

export type Heading = {
  id: string;
  text: string;
  level: number;
  line: number;
  endLine: number;
};

const markdown = new MarkdownIt({ html: false });
markdown.disable('lheading');
markdown.use(taskLists);
addFormatting(markdown);

// MarkdownIt allows some data URLs for images. Sheaf only serves library files.
const validateLink = markdown.validateLink;
markdown.validateLink = url => {
  if (url.trim().toLowerCase().startsWith('data:')) return false;
  return validateLink(url);
};

markdown.renderer.rules.image = (tokens, index, options, env, renderer) => {
  const children = tokens[index].children ?? [];
  const alt = renderer.renderInlineAsText(children, options, env);
  const label = markdown.utils.escapeHtml(alt || 'Image unavailable');
  return `<span class="image-unavailable">${label}</span>`;
};

function headingText(tokens: Token[]): string {
  let text = '';
  for (const token of tokens) {
    if (token.children) {
      text += headingText(token.children);
    } else {
      text += token.content;
    }
  }
  return text;
}

function headingId(text: string, used: Set<string>) {
  const normalized = text.normalize('NFKC').toLowerCase();
  const words = normalized.replace(/[^\p{Letter}\p{Number}\s-]/gu, '').trim();
  const base = words.replace(/\s+/g, '-') || 'heading';

  let id = base;
  let suffix = 2;
  while (used.has(id)) {
    id = base + '-' + suffix;
    suffix++;
  }

  used.add(id);
  return id;
}

markdown.renderer.rules.heading_close = (tokens, index, options, env, renderer) => {
  const openingTag = tokens[index - 2];
  const id = openingTag.attrGet('id');
  const close = renderer.renderToken(tokens, index, options);
  if (!id) return close;

  const href = '#' + encodeURIComponent(id);
  return `<a class="heading-anchor" href="${href}" aria-label="Link to this heading">#</a>` + close;
};

export function renderMarkdown(body: string) {
  const tokens = markdown.parse(body, {});
  const headings: Heading[] = [];
  // Keep heading links separate from the reader's own navigation targets.
  const used = new Set(['main', 'documentation-menu', 'toc-title']);

  for (const [index, token] of tokens.entries()) {
    if (token.type !== 'heading_open') continue;

    // MarkdownIt puts the heading text between the opening and closing tags.
    const text = headingText(tokens[index + 1].children ?? []);
    const id = headingId(text, used);
    const level = Number(token.tag.slice(1));
    const [line, endLine] = token.map ?? [0, 0];
    headings.push({ id, text, level, line, endLine });

    token.attrSet('id', id);
  }

  const html = markdown.renderer.render(tokens, markdown.options, {});
  return { html, headings };
}
