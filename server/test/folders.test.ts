import { mkdir, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { FastifyInstance } from 'fastify';
import { expect, test, vi } from 'vitest';
import * as storage from '../src/storage/index.js';
import { openLibrary } from './library.js';

function postFolder(app: FastifyInstance, title: string, parent: string[] = []) {
  return app.inject({
    method: 'POST',
    url: '/api/folders',
    headers: { 'X-Sheaf': '1' },
    payload: { title, parent },
  });
}

test('a new section keeps its title and gets a URL', async () => {
  const { app } = await openLibrary();
  const response = await postFolder(app, 'Café Notes');

  expect(response.statusCode).toBe(201);
  expect(response.json().path).toEqual(['cafe-notes']);

  const tree = await app.inject('/api/tree');
  expect(tree.json().items[0].title).toBe('Café Notes');
});

test('a subsection goes after the existing pages', async () => {
  const { app, directory } = await openLibrary();
  await mkdir(join(directory, 'linux'));
  await writeFile(join(directory, 'linux', 'setup.md'), 'Setup');

  await postFolder(app, 'Commands', ['linux']);

  const tree = await app.inject('/api/tree');
  const children = tree.json().items[0].children;
  expect(children[0].slug).toBe('setup');
  expect(children[1].path).toEqual(['linux', 'commands']);
});

test('writes require the Sheaf header', async () => {
  const { app } = await openLibrary();
  const response = await app.inject().post('/api/folders').payload({ title: 'Notes' });
  expect(response.statusCode).toBe(403);
});

test('read-only libraries refuse new sections', async ({ onTestFinished }) => {
  const { app } = await openLibrary();
  const readOnly = vi.spyOn(storage, 'isReadOnly').mockResolvedValue(true);
  onTestFinished(() => readOnly.mockRestore());

  const tree = await app.inject('/api/tree');
  expect(tree.json().readOnly).toBe(true);
  const response = await postFolder(app, 'Notes');
  expect(response.statusCode).toBe(403);
});

test('a page and section cannot share a name', async () => {
  const { app, directory } = await openLibrary();
  await writeFile(join(directory, 'notes.md'), 'Notes');
  const response = await postFolder(app, 'Notes');
  expect(response.statusCode).toBe(409);
});

test('a duplicate name does not block the next section', async () => {
  const { app } = await openLibrary();
  await postFolder(app, 'Notes');
  const duplicate = await postFolder(app, 'NOTES');
  const next = await postFolder(app, 'Guides');

  expect(duplicate.statusCode).toBe(409);
  expect(next.statusCode).toBe(201);
});

test('a parent folder must be inside the library', async () => {
  const { app } = await openLibrary();
  const response = await postFolder(app, 'Notes', ['..']);
  expect(response.statusCode).toBe(400);
});

test('a topic cannot have another folder inside it', async () => {
  const { app } = await openLibrary();
  const response = await postFolder(app, 'Four', ['one', 'two', 'three']);
  expect(response.statusCode).toBe(400);
});

test('a failed metadata update removes the new folder', async () => {
  const { app, directory } = await openLibrary();
  await mkdir(join(directory, '_meta.json'));

  const response = await postFolder(app, 'Notes');
  expect(response.statusCode).toBe(409);
  expect(await readdir(directory)).toEqual(['_meta.json']);
});
