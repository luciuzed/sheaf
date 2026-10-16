import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { FastifyInstance } from 'fastify';
import { expect, test } from 'vitest';
import { openLibrary } from './library.js';

function edit(app: FastifyInstance, path: string, title: string) {
  const page = { key: 'editor', title, markdown: 'Updated **notes**' };
  return app.inject({
    method: 'PUT',
    url: '/api/pages/' + path,
    headers: { 'X-Sheaf': '1' },
    payload: { pages: [page] },
  });
}

test('editing the body keeps the filename and front matter', async () => {
  const { app, directory } = await openLibrary();
  const file = join(directory, 'intro.md');
  const header = '---\ntitle: Getting started\ntags: [linux] # keep this\n---\n';
  await writeFile(file, header + 'Old notes');

  const response = await edit(app, 'intro', 'Getting started');
  expect(response.json().saved).toBe(true);
  expect(await readFile(file, 'utf8')).toBe(header + 'Updated **notes**');
});

test('renaming a page keeps its place in the folder', async () => {
  const { app, directory } = await openLibrary();
  const folder = join(directory, 'guides');
  await mkdir(folder);
  await writeFile(join(folder, 'intro.md'), '---\ntitle: Intro\nauthor: Lee\n---\nHello');
  await writeFile(join(folder, 'linux.md'), 'Linux');

  const response = await edit(app, 'guides/intro', 'Windows');
  expect(response.json().pages[0].path).toEqual(['guides', 'windows']);

  const tree = await app.inject('/api/tree');
  const guides = tree.json().items[0];
  expect(guides.children[0].title).toBe('Windows');
  expect(await readFile(join(folder, 'windows.md'), 'utf8')).toContain('author: Lee');
  const original = await app.inject('/api/pages/guides/intro');
  expect(original.statusCode).toBe(404);
});

test('an edit cannot overwrite another page', async () => {
  const { app, directory } = await openLibrary();
  const intro = join(directory, 'intro.md');
  const notes = join(directory, 'notes.md');
  await writeFile(intro, 'First');
  await writeFile(notes, 'Second');

  const response = await edit(app, 'intro', 'Notes');
  expect(response.json().saved).toBe(false);
  expect(response.json().errors[0].message).toContain('existing page or folder');
  expect(await readFile(intro, 'utf8')).toBe('First');
  expect(await readFile(notes, 'utf8')).toBe('Second');
});

test('editing a missing page does not recreate it', async () => {
  const { app } = await openLibrary();
  const response = await edit(app, 'missing', 'Missing');
  expect(response.statusCode).toBe(404);
});

test('the original page survives a failed metadata update', async () => {
  const { app, directory } = await openLibrary();
  const file = join(directory, 'intro.md');
  await writeFile(file, 'Original');
  await mkdir(join(directory, '_meta.json'));

  const response = await edit(app, 'intro', 'New title');
  expect(response.statusCode).toBe(409);
  expect(await readFile(file, 'utf8')).toBe('Original');
  await expect(readFile(join(directory, 'new-title.md'))).rejects.toMatchObject({ code: 'ENOENT' });
});
