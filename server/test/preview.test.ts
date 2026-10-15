import { readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import { openLibrary } from './library.js';

const headers = { 'X-Sheaf': '1' };

test('preview renders a draft without writing files', async () => {
  const { app, directory } = await openLibrary();
  const payload = { markdown: '$ Intro\nHello **world**' };
  const response = await app.inject({ method: 'POST', url: '/api/preview', headers, payload });

  expect(response.json().html).toContain('<strong>world</strong>');
  expect(response.json().headings[0].id).toBe('intro');
  expect(await readdir(directory)).toEqual([]);
});

test('preview resolves images in the current folder', async () => {
  const { app, directory } = await openLibrary();
  await writeFile(join(directory, 'map.svg'), '<svg xmlns="http://www.w3.org/2000/svg"/>');
  const payload = { markdown: '![Map](map.svg)' };
  const response = await app.inject({ method: 'POST', url: '/api/preview', headers, payload });
  expect(response.json().html).toContain('src="/files/map.svg"');
});

test('preview rejects folders outside the library', async () => {
  const { app } = await openLibrary();
  const payload = { directory: ['..'], markdown: 'Draft' };
  const response = await app.inject({ method: 'POST', url: '/api/preview', headers, payload });
  expect(response.statusCode).toBe(400);
});
