import { mkdir, symlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import { openLibrary } from './library.js';

test('returns the original Markdown and the same details as the tree', async () => {
  const { app, directory } = await openLibrary();
  const markdown = '# Welcome\n\nSome **bold** text.\n';
  await writeFile(join(directory, 'welcome.md'), markdown);

  const tree = await app.inject('/api/tree');
  const summary = tree.json().items[0];
  const response = await app.inject('/api/pages/welcome');

  expect(response.statusCode).toBe(200);
  expect(response.json()).toMatchObject({ ...summary, markdown, body: markdown });
});

test('renders the page body without its front matter', async () => {
  const { app, directory } = await openLibrary();
  const markdown = '---\ntitle: Intro\n---\nHello **world**';
  await writeFile(join(directory, 'intro.md'), markdown);

  const response = await app.inject('/api/pages/intro');
  const page = response.json();
  expect(page.html.trim()).toBe('<p>Hello <strong>world</strong></p>');
});

test('the tree and page use the title from front matter', async () => {
  const { app, directory } = await openLibrary();
  const markdown = '---\ntitle: Getting started\n---\nWelcome!';
  await writeFile(join(directory, 'intro.md'), markdown);

  const tree = await app.inject('/api/tree');
  const response = await app.inject('/api/pages/intro');
  const page = response.json();

  expect(tree.json().items[0].title).toBe('Getting started');
  expect(page.title).toBe('Getting started');
  expect(page.markdown).toBe(markdown);
  expect(page.body).toBe('Welcome!');
});

test('a blank title falls back to the filename', async () => {
  const { app, directory } = await openLibrary();
  const markdown = '---\ntitle: "   "\n---\nWelcome!';
  await writeFile(join(directory, 'first-page.md'), markdown);

  const response = await app.inject('/api/pages/first-page');
  expect(response.json().title).toBe('First Page');
  expect(response.json().body).toBe('Welcome!');
});

test('opens a page three folders deep with spaces in its name', async () => {
  const { app, directory } = await openLibrary();
  const folder = join(directory, 'one', 'two', 'three');
  await mkdir(folder, { recursive: true });
  await writeFile(join(folder, 'my notes.md'), 'Hello');

  const response = await app.inject('/api/pages/one/two/three/my%20notes');
  expect(response.json().markdown).toBe('Hello');
});

test('returns 404 for a missing page', async () => {
  const { app } = await openLibrary();
  const response = await app.inject('/api/pages/missing');

  expect(response.statusCode).toBe(404);
  expect(response.json().message).toBe('Page not found.');
});

test('rejects paths deeper than three folders', async () => {
  const { app } = await openLibrary();
  const response = await app.inject('/api/pages/one/two/three/four/notes');
  expect(response.statusCode).toBe(400);
});

test('rejects parent directory references', async () => {
  const { app } = await openLibrary();
  const response = await app.inject('/api/pages/..%2Fprivate');
  expect(response.statusCode).toBe(400);
});

test('does not read pages through linked folders', async () => {
  const { app, directory, root } = await openLibrary();
  const outside = join(root, 'outside');
  await mkdir(outside);
  await writeFile(join(outside, 'private.md'), 'Private');

  const linkType = process.platform === 'win32' ? 'junction' : 'dir';
  await symlink(outside, join(directory, 'linked'), linkType);

  const response = await app.inject('/api/pages/linked/private');
  expect(response.statusCode).toBe(404);
});

test('does not open pages larger than 2 MiB', async () => {
  const { app, directory } = await openLibrary();
  const oversized = Buffer.alloc(2 * 1024 * 1024 + 1);
  await writeFile(join(directory, 'large.md'), oversized);

  const response = await app.inject('/api/pages/large');
  expect(response.statusCode).toBe(404);
});
