import { expect, test } from 'vitest';
import { renderMarkdown } from '../src/markdown/renderer.js';

test('dollar headings appear in the table of contents', () => {
  const { headings } = renderMarkdown('$ Setup\n$$ Linux\n$$$ Ubuntu');
  expect(headings.map(heading => heading.level)).toEqual([1, 2, 3]);
});

test('prices, variables and escaped dollars stay in the paragraph', () => {
  const { html } = renderMarkdown('\\$ costs $5\n$HOME');
  expect(html).toContain('<p>$ costs $5\n$HOME</p>');
});

test('color tags allow bold text', () => {
  const { html } = renderMarkdown('{green}**Ready**{/green}');
  expect(html).toContain('<span class="text-green"><strong>Ready</strong></span>');
});

test('an unfinished color tag stays visible', () => {
  const { html } = renderMarkdown('{blue}Hello');
  expect(html).toContain('{blue}Hello');
});

test('code examples keep their original formatting markers', () => {
  const { html } = renderMarkdown('~~~\n$ {red}Example{/red}\n~~~');
  expect(html).toContain('$ {red}Example{/red}');
});

test('a warning keeps the formatting in its message', () => {
  const { html } = renderMarkdown('> [!WARNING]\n> **Read this**');
  expect(html).toContain('<div class="callout-label">Warning</div>');
  expect(html).toContain('<strong>Read this</strong>');
});

test('a completed task has a checked box', () => {
  const { html } = renderMarkdown('- [x] Done');
  expect(html).toContain('type="checkbox"');
  expect(html).toContain('checked');
});

test('tables have a scrollable container', () => {
  const { html } = renderMarkdown('| Name |\n| --- |\n| Sheaf |');
  expect(html).toContain('class="table-scroll"');
  expect(html).toContain('<td>Sheaf</td>');
});
