import { readFile } from 'node:fs/promises';
import { expect, test } from 'vitest';
import { openLibrary } from './library.js';

test('the guide returns the original Markdown for copying', async () => {
  const { app } = await openLibrary();
  const source = await readFile('docs/format-guide.txt', 'utf8');

  const response = await app.inject('/api/guide');

  expect(response.json().text).toBe(source);
});

test('the guide renders section links and copyable examples', async () => {
  const { app } = await openLibrary();
  const response = await app.inject('/api/guide');
  const { headings, html } = response.json();

  expect(headings[0].id).toBe('write-your-first-page');
  expect(html).toContain('id="write-your-first-page"');
  expect(html).toContain('data-copy-code');
  expect(html).toContain('callout-tip');
});
