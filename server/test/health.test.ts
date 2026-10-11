import { mkdtemp, rmdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import { createApp } from '../src/app.js';

test('health follows the availability of the Markdown folder', async () => {
  const root = await mkdtemp(join(tmpdir(), 'sheaf-'));
  const directory = join(root, 'notes');
  const app = await createApp(directory);

  try {
    const healthy = await app.inject('/api/health');
    expect(healthy.statusCode).toBe(200);
    expect(healthy.json()).toEqual({ status: 'ok' });
    expect(healthy.headers['cache-control']).toBe('no-store');

    await rmdir(directory);
    const unavailable = await app.inject('/api/health');
    expect(unavailable.statusCode).toBe(503);
    expect(unavailable.body).not.toContain(root);
  } finally {
    await app.close();
    await rmdir(root);
  }
});
