import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import { openLibrary } from './library.js';

const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20"/>';

test('the image route returns the original PNG bytes', async () => {
  const { app, directory } = await openLibrary();
  const pixel = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+yZioAAAAASUVORK5CYII=';
  const png = Buffer.from(pixel, 'base64');
  await writeFile(join(directory, 'pixel.png'), png);

  const response = await app.inject('/files/pixel.png');
  expect(response.headers['content-type']).toBe('image/png');
  expect(response.rawPayload).toEqual(png);
});

test('pages use the original image filename and folder', async () => {
  const { app, directory } = await openLibrary();
  const folder = join(directory, 'my guides');
  await mkdir(folder);
  await writeFile(join(folder, 'Map Sketch.svg'), svg);
  await writeFile(join(folder, 'intro.md'), '![Map](<./map sketch.svg>)');

  const response = await app.inject('/api/pages/my%20guides/intro');
  expect(response.json().html).toContain('src="/files/my%20guides/Map%20Sketch.svg"');
});

test('a missing image shows its description', async () => {
  const { app, directory } = await openLibrary();
  await writeFile(join(directory, 'intro.md'), '![Map](missing.png)');

  const response = await app.inject('/api/pages/intro');
  expect(response.json().html).toContain('<span class="image-unavailable">Map</span>');
});

test('SVG files are served with a sandbox policy', async () => {
  const { app, directory } = await openLibrary();
  await writeFile(join(directory, 'map.svg'), svg);

  const response = await app.inject('/files/map.svg');
  expect(response.body).toBe(svg);
  expect(response.headers['content-security-policy']).toContain('sandbox');
});

test('renaming a file to PNG does not make it a PNG', async () => {
  const { app, directory } = await openLibrary();
  await writeFile(join(directory, 'map.png'), svg);

  const response = await app.inject('/files/map.png');
  expect(response.statusCode).toBe(404);
});

test('SVG files with a doctype are rejected', async () => {
  const { app, directory } = await openLibrary();
  await writeFile(join(directory, 'map.svg'), '<!DOCTYPE svg>' + svg);

  const response = await app.inject('/files/map.svg');
  expect(response.statusCode).toBe(404);
});

test('the image route cannot serve library metadata', async () => {
  const { app } = await openLibrary();
  const response = await app.inject('/files/_meta.json');
  expect(response.statusCode).toBe(400);
});
