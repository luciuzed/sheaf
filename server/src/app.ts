import { mkdir, opendir } from 'node:fs/promises';
import Fastify from 'fastify';
import { readTree, isReadOnly } from './storage/index.js';

export async function createApp(directory: string) {
  await mkdir(directory, { recursive: true });
  const app = Fastify();

  app.addHook('onRequest', async (_request, reply) => {
    reply.header('Cache-Control', 'no-store');
    reply.header('X-Content-Type-Options', 'nosniff');
  });

  app.get('/api/health', async (_request, reply) => {
    // A mounted library can disappear while the server is running.
    try {
      const folder = await opendir(directory);
      await folder.close();
    } catch {
      return reply.code(503).send({ message: 'Cannot open the Markdown folder.' });
    }

    return { status: 'ok' };
  });

  app.get('/api/tree', async (_request, reply) => {
    try {
      const items = await readTree(directory);
      const readOnly = await isReadOnly(directory);
      return { items, readOnly };
    } catch {
      return reply.code(503).send({ message: 'Cannot read the Markdown folder.' });
    }
  });

  return app;
}
