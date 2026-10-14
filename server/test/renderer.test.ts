import { expect, test } from 'vitest';
import { renderMarkdown } from '../src/markdown/renderer.js';

test('keeps links to other pages and websites', async () => {
  const { html } = await renderMarkdown('[Intro](/docs/intro) and [Help](https://example.com/help)');

  expect(html).toContain('href="/docs/intro"');
  expect(html).toContain('href="https://example.com/help"');
});

test('shows raw HTML as text', async () => {
  const { html } = await renderMarkdown('<script>alert(1)</script>');
  expect(html).toContain('&lt;script&gt;');
});

test('does not make JavaScript links clickable', async () => {
  const { html } = await renderMarkdown('[Click](javascript:alert(1))');
  expect(html).not.toContain('href=');
});

test('rejects embedded image data in links', async () => {
  const { html } = await renderMarkdown('[Image](data:image/png;base64,AAAA)');
  expect(html).not.toContain('href=');
});

test('shows the description instead of loading a remote image', async () => {
  const { html } = await renderMarkdown('![A & B](https://example.com/photo.png)');
  expect(html).toContain('A &amp; B');
  expect(html).not.toContain('<img');
});

test('heading links use the text without Markdown formatting', async () => {
  const { headings, html } = await renderMarkdown('## Getting **started**');

  expect(headings[0].text).toBe('Getting started');
  expect(headings[0].level).toBe(2);
  expect(html).toContain('<h2 id="getting-started">');
  expect(html).toContain('href="#getting-started"');
});

test('repeated headings get separate links', async () => {
  const { headings } = await renderMarkdown('# Notes\n## Notes');
  expect(headings[0].id).toBe('notes');
  expect(headings[1].id).toBe('notes-2');
});

test('code examples stay out of the table of contents', async () => {
  const { headings } = await renderMarkdown('~~~\n# Example\n~~~');
  expect(headings).toEqual([]);
});

test('JavaScript gets colors for both themes', async () => {
  const { html } = await renderMarkdown('~~~js\nconst count = 1;\n~~~');
  expect(html).toContain('--shiki-light');
  expect(html).toContain('--shiki-dark');
});

test('unknown languages show code as plain text', async () => {
  const { html } = await renderMarkdown('~~~unknown\n<script>\n~~~');
  expect(html).toContain('<code>&lt;script&gt;');
  expect(html).toContain('data-copy-code');
});

test('indented code has a copy button', async () => {
  const { html } = await renderMarkdown('    docker ps');
  expect(html).toContain('<span>Text</span>');
  expect(html).toContain('data-copy-code');
});
