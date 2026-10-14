import { mkdir, opendir } from 'node:fs/promises';
import Fastify, { type FastifyServerOptions } from 'fastify';
import { renderMarkdown } from './markdown/renderer.js';
import { isPagePath, isReadOnly, readPage, readTree } from './storage/index.js';

type PageRoute = { Params: { '*': string } };

export async function createApp(directory: string, options: FastifyServerOptions = {}) {
  await mkdir(directory, { recursive: true });
  const app = Fastify(options);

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

  app.get<PageRoute>('/api/pages/*', async (request, reply) => {
    const parts = request.params['*'].split('/');
    if (!isPagePath(parts)) {
      return reply.code(400).send({ message: 'Invalid page path.' });
    }

    let page;
    try {
      page = await readPage(directory, parts);
    } catch {
      return reply.code(503).send({ message: 'Cannot read the Markdown page.' });
    }

    if (!page) {
      return reply.code(404).send({ message: 'Page not found.' });
    }

    const { html, headings } = await renderMarkdown(page.body);
    return { ...page.summary, markdown: page.markdown, body: page.body, html, headings };
  });

  return app;
}
