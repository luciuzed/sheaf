import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { FastifyInstance } from 'fastify';
import { expect, test } from 'vitest';
import { openLibrary } from './library.js';

function save(app: FastifyInstance, title: string, decision?: 'keep') {
  const page = { key: 'editor', title, markdown: 'Hello **world**', decision };
  return app.inject({
    method: 'POST',
    url: '/api/pages',
    headers: { 'X-Sheaf': '1' },
    payload: { directory: ['guides'], pages: [page] },
  });
}

test('a saved page reopens with its title and formatting', async () => {
  const { app, directory } = await openLibrary();
  await mkdir(join(directory, 'guides'));
  const result = await save(app, 'Linux: Setup');
  expect(result.json().saved).toBe(true);

  const page = await app.inject('/api/pages/guides/linux-setup');
  expect(page.json().title).toBe('Linux: Setup');
  expect(page.json().html).toContain('<strong>world</strong>');
});

test('the filename supplies a missing title for inline Markdown', async () => {
  const { app, directory } = await openLibrary();
  await mkdir(join(directory, 'guides'));
  const page = { key: 'first-steps.md', markdown: '# Tools' };
  const response = await app.inject({
    method: 'POST',
    url: '/api/pages',
    headers: { 'X-Sheaf': '1' },
    payload: { directory: ['guides'], pages: [page] },
  });
  expect(response.json().pages[0].title).toBe('First Steps');
});

test('a matching title leaves the existing page alone', async () => {
  const { app, directory } = await openLibrary();
  await mkdir(join(directory, 'guides'));
  const original = join(directory, 'guides', 'intro.md');
  await writeFile(original, 'Original');

  const result = await save(app, 'Intro');
  expect(result.json().saved).toBe(false);
  expect(result.json().conflicts[0].canReplace).toBe(true);
  expect(await readFile(original, 'utf8')).toBe('Original');
});

test('keeping both skips occupied URLs', async () => {
  const { app, directory } = await openLibrary();
  await mkdir(join(directory, 'guides', 'intro'), { recursive: true });
  await writeFile(join(directory, 'guides', 'intro-2.md'), 'Another page');

  const result = await save(app, 'Intro', 'keep');
  expect(result.json().pages[0].path).toEqual(['guides', 'intro-3']);
  expect(result.json().saved).toBe(true);
});

test('a missing folder is not created by a page save', async () => {
  const { app, directory } = await openLibrary();
  const result = await save(app, 'Intro');
  expect(result.statusCode).toBe(404);
  expect(await readdir(directory)).toEqual([]);
});

test('a failed order update rolls back the new page', async () => {
  const { app, directory } = await openLibrary();
  const folder = join(directory, 'guides');
  await mkdir(join(folder, '_meta.json'), { recursive: true });
  const result = await save(app, 'Intro');
  expect(result.statusCode).toBe(409);
  expect(await readdir(folder)).toEqual(['_meta.json']);
});
