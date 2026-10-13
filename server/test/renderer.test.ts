import { expect, test } from 'vitest';
import { renderMarkdown } from '../src/markdown/renderer.js';

test('keeps links to other pages and websites', () => {
  const { html } = renderMarkdown('[Intro](/docs/intro) and [Help](https://example.com/help)');

  expect(html).toContain('href="/docs/intro"');
  expect(html).toContain('href="https://example.com/help"');
});

test('shows raw HTML as text', () => {
  const { html } = renderMarkdown('<script>alert(1)</script>');
  expect(html).toContain('&lt;script&gt;');
});

test('does not make JavaScript links clickable', () => {
  const { html } = renderMarkdown('[Click](javascript:alert(1))');
  expect(html).not.toContain('href=');
});

test('rejects embedded image data in links', () => {
  const { html } = renderMarkdown('[Image](data:image/png;base64,AAAA)');
  expect(html).not.toContain('href=');
});

test('shows the description instead of loading a remote image', () => {
  const { html } = renderMarkdown('![A & B](https://example.com/photo.png)');
  expect(html).toContain('A &amp; B');
  expect(html).not.toContain('<img');
});

test('heading links use the text without Markdown formatting', () => {
  const { headings, html } = renderMarkdown('## Getting **started**');

  expect(headings[0].text).toBe('Getting started');
  expect(headings[0].level).toBe(2);
  expect(html).toContain('<h2 id="getting-started">');
  expect(html).toContain('href="#getting-started"');
});

test('repeated headings get separate links', () => {
  const { headings } = renderMarkdown('# Notes\n## Notes');
  expect(headings[0].id).toBe('notes');
  expect(headings[1].id).toBe('notes-2');
});

test('code examples stay out of the table of contents', () => {
  const { headings } = renderMarkdown('~~~\n# Example\n~~~');
  expect(headings).toEqual([]);
});
