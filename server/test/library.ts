import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { onTestFinished } from 'vitest';
import { createApp } from '../src/app.js';

export async function openLibrary() {
  const root = await mkdtemp(join(tmpdir(), 'sheaf-'));
  const directory = join(root, 'notes');
  const app = await createApp(directory);

  onTestFinished(async () => {
    await app.close();
    await rm(root, { recursive: true, force: true });
  });

  return { app, directory, root };
}
