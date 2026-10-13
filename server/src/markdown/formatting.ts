import type { MarkdownIt, StateBlock, StateCore, StateInline } from 'markdown-it';

const colors = ['red', 'orange', 'yellow', 'green', 'blue', 'purple', 'gray'];
const callouts = new Map([
  ['[!NOTE]', 'Note'],
  ['[!TIP]', 'Tip'],
  ['[!WARNING]', 'Warning'],
]);

function dollarHeading(state: StateBlock, line: number, endLine: number, silent: boolean) {
  if (state.sCount[line] !== state.blkIndent) return false;

  const start = state.bMarks[line] + state.tShift[line];
  const source = state.src.slice(start, state.eMarks[line]);
  const space = source.indexOf(' ');
  if (space < 1 || space > 3) return false;

  const marker = source.slice(0, space);
  if (marker !== '$' && marker !== '$$' && marker !== '$$$') return false;
  if (silent) return true;

  // Use the same tokens as a standard heading so links and line numbers work.
  const tag = 'h' + marker.length;
  const opening = state.push('heading_open', tag, 1);
  opening.markup = marker;
  opening.map = [line, line + 1];

  const text = state.push('inline', '', 0);
  text.content = source.slice(space + 1).trim();
  text.map = opening.map;
  text.children = [];

  state.push('heading_close', tag, -1).markup = marker;
  state.line = line + 1;
  return true;
}

function coloredText(state: StateInline, silent: boolean) {
  if (state.src[state.pos] !== '{' || state.env.insideColor) return false;

  const color = colors.find(name => state.src.startsWith('{' + name + '}', state.pos));
  if (!color) return false;

  const start = state.pos + color.length + 2;
  const closing = '{/' + color + '}';
  const end = state.src.indexOf(closing, start);
  if (end === -1 || end + closing.length > state.posMax) return false;

  const content = state.src.slice(start, end);
  if (content.includes('\n')) return false;

  if (!silent) {
    const span = state.push('colored_text', 'span', 0);
    span.attrSet('class', 'text-' + color);
    span.children = [];
    const env = { ...state.env, insideColor: true };
    state.md.inline.parse(content, state.md, env, span.children);
  }

  state.pos = end + closing.length;
  return true;
}

function markCallouts(state: StateCore) {
  const { tokens } = state;
  for (const [index, quote] of tokens.entries()) {
    if (quote.type !== 'blockquote_open') continue;
    if (tokens[index + 1]?.type !== 'paragraph_open') continue;

    const text = tokens[index + 2];
    if (text?.type !== 'inline') continue;

    const firstLine = text.content.split('\n', 1)[0];
    const label = callouts.get(firstLine.trimEnd());
    if (!label) continue;

    quote.attrSet('class', 'callout callout-' + label.toLowerCase());
    quote.meta = { label };
    text.content = text.content.slice(firstLine.length + 1);

    if (!text.content) {
      // Remove the empty paragraph that held just the label.
      tokens.splice(index + 1, 3);
      continue;
    }

    text.children = [];
    state.md.inline.parse(text.content, state.md, state.env, text.children);
  }
}

export function addFormatting(markdown: MarkdownIt) {
  markdown.block.ruler.before('heading', 'dollar_heading', dollarHeading, {
    alt: ['paragraph', 'reference', 'blockquote'],
  });
  markdown.inline.ruler.before('text', 'colored_text', coloredText);
  markdown.core.ruler.after('inline', 'callouts', markCallouts);

  const rules = markdown.renderer.rules;
  rules.colored_text = (tokens, index, options, env, renderer) => {
    const span = tokens[index];
    const content = renderer.renderInline(span.children ?? [], options, env);
    return `<span${renderer.renderAttrs(span)}>${content}</span>`;
  };

  rules.blockquote_open = (tokens, index, options, env, renderer) => {
    const opening = renderer.renderToken(tokens, index, options);
    const label = tokens[index].meta?.label;
    if (!label) return opening;
    return opening + `<div class="callout-label">${label}</div>\n`;
  };

  rules.table_open = () => '<div class="table-scroll" tabindex="0" role="region" aria-label="Table"><table>\n';
  rules.table_close = () => '</table></div>\n';
}
