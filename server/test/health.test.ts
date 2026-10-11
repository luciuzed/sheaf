import { rmdir } from 'node:fs/promises';
import { expect, test } from 'vitest';
import { openLibrary } from './library.js';

test('a new library is ready to use', async () => {
  const { app } = await openLibrary();
  const response = await app.inject('/api/health');

  expect(response.statusCode).toBe(200);
  expect(response.json()).toEqual({ status: 'ok' });
  expect(response.headers['cache-control']).toBe('no-store');
});

test('health fails when the library folder disappears', async () => {
  const { app, directory, root } = await openLibrary();
  await rmdir(directory);

  const response = await app.inject('/api/health');
  expect(response.statusCode).toBe(503);
  expect(response.body).not.toContain(root);
});
