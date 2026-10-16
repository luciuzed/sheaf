import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import { openLibrary } from './library.js';

const headers = { 'X-Sheaf': '1' };

test('renaming a section keeps its pages and position', async () => {
  const { app, directory } = await openLibrary();
  await mkdir(join(directory, 'guides'));
  await writeFile(join(directory, 'guides', 'intro.md'), 'Hello');
  await writeFile(join(directory, 'notes.md'), 'Notes');

  const response = await app.inject({
    method: 'PATCH', url: '/api/folders/guides', headers, payload: { title: 'User guides' },
  });

  expect(response.json().path).toEqual(['user-guides']);
  expect(await readFile(join(directory, 'user-guides', 'intro.md'), 'utf8')).toBe('Hello');
  const tree = await app.inject('/api/tree');
  expect(tree.json().items[0].title).toBe('User guides');
});

test('a section cannot take an existing page URL', async () => {
  const { app, directory } = await openLibrary();
  await mkdir(join(directory, 'guides'));
  await writeFile(join(directory, 'notes.md'), 'Notes');

  const response = await app.inject({
    method: 'PATCH', url: '/api/folders/guides', headers, payload: { title: 'Notes' },
  });

  expect(response.statusCode).toBe(409);
  expect(await readdir(directory)).toContain('guides');
});

test('deleting a page leaves shared images in place', async () => {
  const { app, directory } = await openLibrary();
  await writeFile(join(directory, 'map.md'), '![](map.png) ![](logo.png)');
  await writeFile(join(directory, 'intro.md'), '![](./LOGO.png)');
  await writeFile(join(directory, 'map.png'), 'map');
  await writeFile(join(directory, 'logo.png'), 'logo');

  const response = await app.inject({ method: 'DELETE', url: '/api/pages/map', headers });

  expect(response.statusCode).toBe(204);
  const [batch] = await readdir(join(directory, '.trash'));
  expect(await readdir(join(directory, '.trash', batch))).toEqual(['map.md', 'map.png']);
  expect(await readFile(join(directory, 'logo.png'), 'utf8')).toBe('logo');
});

test('the trash keeps the whole section together', async () => {
  const { app, directory } = await openLibrary();
  await mkdir(join(directory, 'guides'));
  await writeFile(join(directory, 'guides', 'intro.md'), 'Hello');

  const response = await app.inject({ method: 'DELETE', url: '/api/folders/guides', headers });

  expect(response.statusCode).toBe(204);
  const [batch] = await readdir(join(directory, '.trash'));
  const page = join(directory, '.trash', batch, 'guides', 'intro.md');
  expect(await readFile(page, 'utf8')).toBe('Hello');
  const tree = await app.inject('/api/tree');
  expect(tree.json().items).toEqual([]);
});

test('a failed metadata update puts the page back', async () => {
  const { app, directory } = await openLibrary();
  await mkdir(join(directory, '_meta.json'));
  await writeFile(join(directory, 'notes.md'), 'Keep this');

  const response = await app.inject({ method: 'DELETE', url: '/api/pages/notes', headers });

  expect(response.statusCode).toBe(409);
  expect(await readFile(join(directory, 'notes.md'), 'utf8')).toBe('Keep this');
});
