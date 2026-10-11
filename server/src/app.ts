import { mkdir, opendir } from 'node:fs/promises';
import Fastify from 'fastify';

export async function createApp(directory: string) {
  await mkdir(directory, { recursive: true });
  const app = Fastify();

  app.get('/api/health', async (_request, reply) => {
    reply.header('Cache-Control', 'no-store');
    reply.header('X-Content-Type-Options', 'nosniff');

    // A mounted library can disappear while the server is running.
    try {
      const folder = await opendir(directory);
      await folder.close();
    } catch {
      return reply.code(503).send({ message: 'Cannot open the Markdown folder.' });
    }

    return { status: 'ok' };
  });

  return app;
}
