import { mkdir, stat, symlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import { openLibrary } from './library.js';

test('a section can have a custom title and page order', async () => {
  const { app, directory } = await openLibrary();
  const folder = join(directory, 'linux');
  await mkdir(folder);
  await writeFile(join(folder, 'commands.md'), 'Examples');
  await writeFile(join(folder, 'setup.md'), 'Install');
  const metadata = { title: 'Linux Guides', order: ['setup'] };
  await writeFile(join(folder, '_meta.json'), JSON.stringify(metadata));

  const response = await app.inject('/api/tree');
  const section = response.json().items[0];
  expect(section.title).toBe('Linux Guides');
  expect(section.children[0].slug).toBe('setup');
  expect(section.children[1].slug).toBe('commands');
});

test('invalid metadata leaves the library readable', async () => {
  const { app, directory } = await openLibrary();
  await writeFile(join(directory, '_meta.json'), '{');
  await writeFile(join(directory, 'welcome.md'), 'Welcome');

  const response = await app.inject('/api/tree');
  expect(response.json().items[0].slug).toBe('welcome');
});

test('a new library is empty and writable', async () => {
  const { app } = await openLibrary();
  const response = await app.inject('/api/tree');

  expect(response.statusCode).toBe(200);
  expect(response.json()).toEqual({ items: [], readOnly: false });
});

test('new pages appear in alphabetical order on refresh', async () => {
  const { app, directory } = await openLibrary();
  await mkdir(join(directory, 'guides'));
  await app.inject('/api/tree');

  await writeFile(join(directory, 'about.md'), 'About');
  const response = await app.inject('/api/tree');
  const { items } = response.json();

  expect(items).toHaveLength(2);
  expect(items[0]).toMatchObject({ kind: 'page', slug: 'about', title: 'About', path: ['about'] });
  expect(items[0].updatedAt).toEqual(expect.any(String));
  expect(items[1].slug).toBe('guides');
});

test('nested pages use the filename for the title and path', async () => {
  const { app, directory } = await openLibrary();
  const guides = join(directory, 'user-guides');
  const file = join(guides, 'first_steps.md');
  await mkdir(guides);
  await writeFile(file, 'Getting started');
  const info = await stat(file);

  const response = await app.inject('/api/tree');
  const folder = response.json().items[0];
  const page = folder.children[0];

  expect(folder.kind).toBe('folder');
  expect(folder.slug).toBe('user-guides');
  expect(folder.title).toBe('User Guides');
  expect(folder.path).toEqual(['user-guides']);
  expect(page.kind).toBe('page');
  expect(page.slug).toBe('first_steps');
  expect(page.title).toBe('First Steps');
  expect(page.path).toEqual(['user-guides', 'first_steps']);
  expect(page.updatedAt).toBe(info.mtime.toISOString());
});

test('a folder takes priority over a page with the same name', async () => {
  const { app, directory } = await openLibrary();
  await mkdir(join(directory, 'guides'));
  await writeFile(join(directory, 'guides.md'), 'Duplicate');

  const response = await app.inject('/api/tree');
  const { items } = response.json();
  expect(items).toHaveLength(1);
  expect(items[0].kind).toBe('folder');
});

test('the third folder can contain pages but no more folders', async () => {
  const { app, directory } = await openLibrary();
  const third = join(directory, 'one', 'two', 'three');
  await mkdir(join(third, 'four'), { recursive: true });
  await writeFile(join(third, 'notes.md'), 'Notes');

  const response = await app.inject('/api/tree');
  const first = response.json().items[0];
  const second = first.children[0];
  const thirdFolder = second.children[0];

  expect(thirdFolder.children).toHaveLength(1);
  expect(thirdFolder.children[0].path).toEqual(['one', 'two', 'three', 'notes']);
});

test('linked folders are hidden', async () => {
  const { app, directory, root } = await openLibrary();
  const outside = join(root, 'outside');
  const linkType = process.platform === 'win32' ? 'junction' : 'dir';
  await mkdir(outside);
  await symlink(outside, join(directory, 'linked'), linkType);

  const response = await app.inject('/api/tree');
  expect(response.json().items).toEqual([]);
});

test('internal files and unsupported pages are hidden', async () => {
  const { app, directory } = await openLibrary();
  await mkdir(join(directory, '.trash'));
  await writeFile(join(directory, '_draft.md'), 'Draft');
  await writeFile(join(directory, 'notes.txt'), 'Notes');
  await writeFile(join(directory, 'large.md'), Buffer.alloc(2 * 1024 * 1024 + 1));

  const response = await app.inject('/api/tree');
  expect(response.json().items).toEqual([]);
});
