import MarkdownIt, { type Token } from 'markdown-it';
import taskLists from 'markdown-it-task-lists';
import { bundledLanguages, codeToHtml, type BundledLanguage } from 'shiki';
import { addFormatting } from './formatting.js';
import { imageReference } from '../storage/names.js';
import { imageLocations } from './image-source.js';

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

type ImageUrl = (name: string) => string | undefined;
const renderImage = markdown.renderer.rules.image!;

markdown.renderer.rules.image = (tokens, index, options, env, renderer) => {
  const image = tokens[index];
  const name = imageReference(String(image.attrGet('src') ?? ''));
  const imageUrl = env?.imageUrl as ImageUrl | undefined;
  if (name && imageUrl) {
    const url = imageUrl(name);
    if (url) {
      image.attrSet('src', url);
      image.attrSet('loading', 'lazy');
      return renderImage(tokens, index, options, env, renderer);
    }
  }

  const children = image.children ?? [];
  const alt = renderer.renderInlineAsText(children, options, env);
  const label = markdown.utils.escapeHtml(alt || 'Image unavailable');
  return `<span class="image-unavailable">${label}</span>`;
};

function plainText(tokens: Token[]): string {
  let text = '';
  for (const token of tokens) {
    if (token.type === 'softbreak' || token.type === 'hardbreak') {
      text += ' ';
    } else if (token.children) {
      text += plainText(token.children);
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

function codeLanguage(token: Token) {
  return token.info.trim().split(/\s/, 1)[0];
}

async function highlightCode(token: Token) {
  const language = codeLanguage(token).toLowerCase();
  if (!Object.hasOwn(bundledLanguages, language)) return;

  const html = await codeToHtml(token.content, {
    lang: language as BundledLanguage,
    themes: { light: 'github-light', dark: 'github-dark' },
    defaultColor: false,
  });
  token.meta = { html };
}

function renderCode(tokens: Token[], index: number) {
  const token = tokens[index];
  const label = markdown.utils.escapeHtml(codeLanguage(token) || 'Text');
  let code = token.meta?.html;
  if (!code) {
    const text = markdown.utils.escapeHtml(token.content);
    code = `<pre><code>${text}</code></pre>`;
  }

  return `<div class="code-block">
    <div class="code-header">
      <span>${label}</span>
      <button type="button" data-copy-code>Copy</button>
    </div>
    ${code}
  </div>\n`;
}

markdown.renderer.rules.fence = renderCode;
markdown.renderer.rules.code_block = renderCode;

export function firstHeading(body: string) {
  const tokens = markdown.parse(body, {});
  for (const [index, token] of tokens.entries()) {
    if (token.type !== 'heading_open' || token.tag !== 'h1' || !token.map) continue;
    const text = plainText(tokens[index + 1].children ?? []).trim();
    const [start, end] = token.map;
    if (text) return { text, start, end };
  }
}

export function pageImages(body: string) {
  if (!body.includes('![')) return [];
  return imageLocations(body, markdown.parse(body, {}), markdown.normalizeLink);
}

export function referencedImages(body: string) {
  const names = new Set<string>();
  for (const image of pageImages(body)) {
    const name = imageReference(image.url);
    if (name) names.add(name.toLowerCase());
  }
  return names;
}

function parsePage(body: string) {
  const tokens = markdown.parse(body, {});
  const headings: Heading[] = [];
  // Keep heading links separate from the reader's own navigation targets.
  const used = new Set(['main', 'documentation-menu', 'toc-title']);

  for (const [index, token] of tokens.entries()) {
    if (token.type !== 'heading_open') continue;

    // MarkdownIt puts the heading text between the opening and closing tags.
    const text = plainText(tokens[index + 1].children ?? []);
    const id = headingId(text, used);
    const level = Number(token.tag.slice(1));
    const [line, endLine] = token.map ?? [0, 0];
    headings.push({ id, text, level, line, endLine });

    token.attrSet('id', id);
  }

  return { tokens, headings };
}

export function searchSections(body: string) {
  const { tokens, headings } = parsePage(body);
  let section = { heading: '', anchor: '', text: '' };
  const sections = [section];
  let nextHeading = 0;

  for (const [index, token] of tokens.entries()) {
    if (token.type === 'heading_open') {
      const heading = headings[nextHeading++];
      section = { heading: heading.text, anchor: heading.id, text: '' };
      sections.push(section);
    } else if (token.type === 'inline' && tokens[index - 1]?.type !== 'heading_open') {
      section.text += plainText(token.children ?? []) + '\n';
    } else if (token.type === 'fence' || token.type === 'code_block') {
      section.text += token.content + '\n';
    }
  }
  return sections;
}

export async function renderMarkdown(body: string, imageUrl?: ImageUrl) {
  const { tokens, headings } = parsePage(body);
  // MarkdownIt renders synchronously, so prepare the highlighted blocks first.
  const fences = tokens.filter(token => token.type === 'fence');
  await Promise.all(fences.map(highlightCode));

  const html = markdown.renderer.render(tokens, markdown.options, { imageUrl });
  return { html, headings };
}
