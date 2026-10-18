import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import { openLibrary } from './library.js';

const headers = { 'X-Sheaf': '1' };

test('search finds a page by title and shows its folder name', async () => {
  const { app, directory } = await openLibrary();
  const folder = join(directory, 'linux');
  await mkdir(folder);
  await writeFile(join(folder, '_meta.json'), '{"title":"Linux guides"}');
  await writeFile(join(folder, 'intro.md'), '---\ntitle: Networking\n---\nStart here.');

  const response = await app.inject('/api/search?q=network');
  const [hit] = response.json().results;

  expect(hit.title).toBe('Networking');
  expect(hit.location).toEqual(['Linux guides']);
  expect(hit.path).toEqual(['linux', 'intro']);
});

test('code matches link to the right occurrence of a repeated heading', async () => {
  const { app, directory } = await openLibrary();
  const body = ['## Start', 'Notes', '## Start', '```sh', 'docker compose up', '```'];
  await writeFile(join(directory, 'setup.md'), body.join('\n'));

  const response = await app.inject('/api/search?q=compose');
  const [hit] = response.json().results;

  expect(hit.heading).toBe('Start');
  expect(hit.anchor).toBe('start-2');
  expect(hit.snippet).toContainEqual({ text: 'compose', match: true });
});

test('a page with several matching headings appears once', async () => {
  const { app, directory } = await openLibrary();
  await writeFile(join(directory, 'guide.md'), '$ Connect locally\n\n$ Connect remotely');

  const response = await app.inject('/api/search?q=connect');

  expect(response.json().results).toHaveLength(1);
});

test('a match inside a variable name keeps the original spelling', async () => {
  const { app, directory } = await openLibrary();
  await writeFile(join(directory, 'example.md'), 'Run `bridgeConnectorProbe`.');

  const response = await app.inject('/api/search?q=connect');
  const [hit] = response.json().results;

  expect(hit.snippet).toContainEqual({ text: 'Connect', match: true });
});

test('search picks up edits made outside the app', async () => {
  const { app, directory } = await openLibrary();
  const file = join(directory, 'notes.md');
  await writeFile(file, 'Pineapple');
  const before = await app.inject('/api/search?q=pineapple');
  expect(before.json().results).toHaveLength(1);

  await writeFile(file, 'Apricot');
  const after = await app.inject('/api/search?q=pineapple');
  expect(after.json().results).toEqual([]);

  const updated = await app.inject('/api/search?q=apricot');
  expect(updated.json().results).toHaveLength(1);
});

test('punctuation in a code search is literal', async () => {
  const { app, directory } = await openLibrary();
  await writeFile(join(directory, 'code.md'), 'Use `items[0]` here.');

  const response = await app.inject('/api/search?q=items%5B0%5D');
  const [hit] = response.json().results;

  expect(hit.snippet).toContainEqual({ text: 'items[0]', match: true });
});

test('renaming a page updates its search link', async () => {
  const { app, directory } = await openLibrary();
  await writeFile(join(directory, 'notes.md'), 'Cinnamon');
  await app.inject('/api/search?q=cinnamon');

  const page = { key: 'editor', title: 'Spices', markdown: 'Cinnamon' };
  await app.inject({ method: 'PUT', url: '/api/pages/notes', headers, payload: { pages: [page] } });
  const response = await app.inject('/api/search?q=cinnamon');

  expect(response.json().results).toHaveLength(1);
  expect(response.json().results[0].path).toEqual(['spices']);
});

test('moving a page to the trash removes it from search', async () => {
  const { app, directory } = await openLibrary();
  await writeFile(join(directory, 'notes.md'), 'Cinnamon');
  await app.inject('/api/search?q=cinnamon');

  await app.inject({ method: 'DELETE', url: '/api/pages/notes', headers });
  const response = await app.inject('/api/search?q=cinnamon');

  expect(response.json().results).toEqual([]);
});

test('a blank query returns no results', async () => {
  const { app } = await openLibrary();
  const response = await app.inject('/api/search?q=%20');
  expect(response.json().results).toEqual([]);
});

test('queries longer than 200 characters are rejected', async () => {
  const { app } = await openLibrary();
  const response = await app.inject('/api/search?q=' + 'a'.repeat(201));
  expect(response.statusCode).toBe(400);
});
