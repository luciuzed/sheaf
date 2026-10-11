import { expect, test } from 'vitest';
import { readMarkdown } from '../src/markdown/front-matter.js';

test('invalid YAML stays in the page body', () => {
  const markdown = '---\ntitle: [unfinished\n---\nNotes';
  expect(readMarkdown(markdown).body).toBe(markdown);
});

test('a missing closing line leaves the page intact', () => {
  const markdown = '---\ntitle: Draft\nNotes';
  expect(readMarkdown(markdown).body).toBe(markdown);
});

test('reads Windows line endings and a leading byte order mark', () => {
  const page = readMarkdown('\uFEFF---\r\ntitle: Notes\r\n---\r\nOne\r\nTwo');
  expect(page.title).toBe('Notes');
  expect(page.body).toBe('One\nTwo');
});
