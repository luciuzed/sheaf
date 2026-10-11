import MarkdownIt from 'markdown-it';

const markdown = new MarkdownIt({ html: false });
markdown.disable('lheading');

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

export function renderMarkdown(body: string) {
  return markdown.render(body);
}
