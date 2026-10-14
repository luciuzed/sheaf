import { expect, test } from 'vitest';
import { renderMarkdown } from '../src/markdown/renderer.js';

test('dollar headings appear in the table of contents', async () => {
  const { headings } = await renderMarkdown('$ Setup\n$$ Linux\n$$$ Ubuntu');
  expect(headings.map(heading => heading.level)).toEqual([1, 2, 3]);
});

test('prices, variables and escaped dollars stay in the paragraph', async () => {
  const { html } = await renderMarkdown('\\$ costs $5\n$HOME');
  expect(html).toContain('<p>$ costs $5\n$HOME</p>');
});

test('color tags allow bold text', async () => {
  const { html } = await renderMarkdown('{green}**Ready**{/green}');
  expect(html).toContain('<span class="text-green"><strong>Ready</strong></span>');
});

test('an unfinished color tag stays visible', async () => {
  const { html } = await renderMarkdown('{blue}Hello');
  expect(html).toContain('{blue}Hello');
});

test('code examples keep their original formatting markers', async () => {
  const { html } = await renderMarkdown('~~~\n$ {red}Example{/red}\n~~~');
  expect(html).toContain('$ {red}Example{/red}');
});

test('a warning keeps the formatting in its message', async () => {
  const { html } = await renderMarkdown('> [!WARNING]\n> **Read this**');
  expect(html).toContain('<div class="callout-label">Warning</div>');
  expect(html).toContain('<strong>Read this</strong>');
});

test('a completed task has a checked box', async () => {
  const { html } = await renderMarkdown('- [x] Done');
  expect(html).toContain('type="checkbox"');
  expect(html).toContain('checked');
});

test('tables have a scrollable container', async () => {
  const { html } = await renderMarkdown('| Name |\n| --- |\n| Sheaf |');
  expect(html).toContain('class="table-scroll"');
  expect(html).toContain('<td>Sheaf</td>');
});
