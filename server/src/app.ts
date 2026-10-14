import { mkdir, opendir } from 'node:fs/promises';
import Fastify, { type FastifyServerOptions } from 'fastify';
import { imageType } from './markdown/images.js';
import { renderMarkdown } from './markdown/renderer.js';
import { imageNames, isFolderPath, isPagePath, isReadOnly, readImage, readPage, readTree } from './storage/index.js';
import { isImageName } from './storage/names.js';

type PathRoute = { Params: { '*': string } };

function pageImages(folder: string[], names: string[]) {
  const urls = new Map<string, string>();
  for (const name of names) {
    const path = [...folder, name].map(encodeURIComponent).join('/');
    urls.set(name.toLowerCase(), '/files/' + path);
  }
  return (name: string) => urls.get(name.toLowerCase());
}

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

  app.get<PathRoute>('/api/pages/*', async (request, reply) => {
    const parts = request.params['*'].split('/');
    if (!isPagePath(parts)) {
      return reply.code(400).send({ message: 'Invalid page path.' });
    }

    const folder = parts.slice(0, -1);
    let page;
    let names;
    try {
      page = await readPage(directory, parts);
      if (!page) {
        return reply.code(404).send({ message: 'Page not found.' });
      }
      names = await imageNames(directory, folder);
    } catch {
      return reply.code(503).send({ message: 'Cannot read the Markdown page.' });
    }

    const { html, headings } = await renderMarkdown(page.body, pageImages(folder, names));
    return { ...page.summary, markdown: page.markdown, body: page.body, html, headings };
  });

  app.get<PathRoute>('/files/*', async (request, reply) => {
    const folder = request.params['*'].split('/');
    const name = folder.pop();
    if (!name || !isImageName(name) || !isFolderPath(folder)) {
      return reply.code(400).send({ message: 'Invalid image path.' });
    }

    let bytes;
    try {
      bytes = await readImage(directory, folder, name);
    } catch {
      return reply.code(503).send({ message: 'Cannot read the image.' });
    }

    const type = bytes && await imageType(name, bytes);
    if (!bytes || !type) {
      return reply.code(404).send({ message: 'Image not found.' });
    }

    if (type === 'image/svg+xml') {
      reply.header('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; sandbox");
    }
    return reply.header('Cache-Control', 'no-cache').type(type).send(bytes);
  });

  return app;
}
