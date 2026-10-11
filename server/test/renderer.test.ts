import { expect, test } from 'vitest';
import { renderMarkdown } from '../src/markdown/renderer.js';

test('keeps links to other pages and websites', () => {
  const html = renderMarkdown('[Intro](/docs/intro) and [Help](https://example.com/help)');

  expect(html).toContain('href="/docs/intro"');
  expect(html).toContain('href="https://example.com/help"');
});

test('shows raw HTML as text', () => {
  const html = renderMarkdown('<script>alert(1)</script>');
  expect(html).toContain('&lt;script&gt;');
});

test('does not make JavaScript links clickable', () => {
  const html = renderMarkdown('[Click](javascript:alert(1))');
  expect(html).not.toContain('href=');
});

test('rejects embedded image data in links', () => {
  const html = renderMarkdown('[Image](data:image/png;base64,AAAA)');
  expect(html).not.toContain('href=');
});

test('shows the description instead of loading a remote image', () => {
  const html = renderMarkdown('![A & B](https://example.com/photo.png)');
  expect(html).toContain('A &amp; B');
  expect(html).not.toContain('<img');
});
