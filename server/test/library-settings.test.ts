import { mkdir, readFile, readdir, symlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { FastifyInstance } from 'fastify';
import { expect, test } from 'vitest';
import { createApp } from '../src/app.js';
import { openLibrary } from './library.js';

function switchFolder(app: FastifyInstance, directory: string) {
  return app.inject({
    method: 'PUT',
    url: '/api/settings/library',
    headers: { 'X-Sheaf': '1' },
    payload: { directory },
  });
}

test('browsing a subfolder does not change the library', async () => {
  const { app, directory } = await openLibrary();
  const notes = join(directory, 'work', 'notes');
  await mkdir(notes, { recursive: true });

  const response = await app.inject('/api/settings/library?browse=work');

  expect(response.json().directory).toBe(directory);
  expect(response.json().folders).toContain(notes);
});

test('switching folders updates pages and search without moving notes', async () => {
  const { app, directory } = await openLibrary();
  const work = join(directory, 'Work notes');
  await mkdir(work);
  await writeFile(join(directory, 'intro.md'), 'Weekend');
  await writeFile(join(work, 'intro.md'), 'Monday');

  const changed = await switchFolder(app, 'Work notes');
  expect(changed.json().directory).toBe(work);

  const page = await app.inject('/api/pages/intro');
  const search = await app.inject('/api/search?q=weekend');
  expect(page.json().body).toBe('Monday');
  expect(search.json().results).toEqual([]);
  expect(await readFile(join(directory, 'intro.md'), 'utf8')).toBe('Weekend');
  expect(await readdir(work)).toEqual(['intro.md']);
});

test('new pages go to the selected folder after a restart', async () => {
  const { app, directory } = await openLibrary();
  const work = join(directory, 'work');
  const guides = join(work, 'guides');
  await mkdir(guides, { recursive: true });
  await switchFolder(app, work);
  await app.close();

  const restarted = await createApp(directory);
  try {
    const response = await restarted.inject('/api/settings/library');
    expect(response.json().directory).toBe(work);

    const page = { key: 'editor', title: 'Setup', markdown: 'Instructions' };
    await restarted.inject({
      method: 'POST',
      url: '/api/pages',
      headers: { 'X-Sheaf': '1' },
      payload: { directory: ['guides'], pages: [page] },
    });
    expect(await readFile(join(guides, 'setup.md'), 'utf8')).toContain('Instructions');
  } finally {
    await restarted.close();
  }
});

test('the folder picker stays inside the shared directory', async () => {
  const { app, root } = await openLibrary();
  const outside = encodeURIComponent(root);
  const response = await app.inject('/api/settings/library?browse=' + outside);
  expect(response.statusCode).toBe(400);
});

test('a missing folder is never created by switching', async () => {
  const { app, directory } = await openLibrary();
  const response = await switchFolder(app, 'missing');

  expect(response.statusCode).toBe(400);
  expect(await readdir(directory)).toEqual([]);
});

test('a linked folder cannot lead outside the shared folder', async () => {
  const { app, root, directory } = await openLibrary();
  const outside = join(root, 'outside');
  await mkdir(outside);
  await symlink(outside, join(directory, 'shortcut'), 'junction');

  const response = await switchFolder(app, 'shortcut');

  expect(response.statusCode).toBe(400);
  const settings = await app.inject('/api/settings/library');
  expect(settings.json().folders).not.toContain(join(directory, 'shortcut'));
});

test('a failed settings write keeps the previous library active', async () => {
  const { app, root, directory } = await openLibrary();
  await mkdir(join(directory, 'work'));
  await writeFile(join(root, '.sheaf'), 'Not a folder');

  const response = await switchFolder(app, 'work');

  expect(response.statusCode).toBe(400);
  const settings = await app.inject('/api/settings/library');
  expect(settings.json().directory).toBe(directory);
});
