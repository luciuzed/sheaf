import { mkdir, opendir } from 'node:fs/promises';
import Fastify, { type FastifyServerOptions } from 'fastify';
import { z } from 'zod';
import { RequestError } from './errors.js';
import { readMarkdown } from './markdown/front-matter.js';
import { imageType } from './markdown/images.js';
import { renderMarkdown } from './markdown/renderer.js';
import { imageNames, isFolderPath, isPagePath, isReadOnly, maxMarkdown, readImage, readPage, readTree } from './storage/index.js';
import { isImageName } from './storage/names.js';
import { createFolder, renameFolder } from './storage/folders.js';
import { moveToTrash } from './storage/trash.js';
import { createPage, editPage } from './storage/pages.js';

type PathRoute = { Params: { '*': string } };

const titleSchema = z.string().trim().min(1).max(200);
const folderInput = z.object({
  title: titleSchema,
  parent: z.array(z.string()).max(2).default([]),
});

const previewInput = z.object({
  directory: z.array(z.string()).refine(isFolderPath).default([]),
  markdown: z.string(),
});

const pageInput = z.object({
  directory: z.array(z.string()).min(1).refine(isFolderPath),
  checkOnly: z.boolean().default(false),
  pages: z.array(z.object({
    key: z.string().min(1).max(240),
    title: titleSchema,
    markdown: z.string(),
    decision: z.literal('keep').optional(),
  })).length(1),
});

const editInput = pageInput.omit({ directory: true });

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
  const app = Fastify({ bodyLimit: 5 * 1024 * 1024, ...options });

  app.addHook('onRequest', async (request, reply) => {
    reply.header('Cache-Control', 'no-store');
    reply.header('X-Content-Type-Options', 'nosniff');

    if (['GET', 'HEAD', 'OPTIONS'].includes(request.method)) return;
    if (request.headers['x-sheaf'] !== '1') {
      throw new RequestError(403, 'This request requires the X-Sheaf header.');
    }
  });

  app.setErrorHandler((error: Error & { code?: string; statusCode?: number }, request, reply) => {
    if (error.code === 'EACCES' || error.code === 'EROFS' || error.code === 'EPERM') {
      return reply.code(403).send({ message: 'Permission denied. Check the folder permissions.' });
    }
    if (error.code === 'ENOENT' || error.code === 'ENOTDIR') {
      return reply.code(404).send({ message: 'Folder not found.' });
    }
    if (error.code === 'EEXIST') {
      return reply.code(409).send({ message: 'That name is already in use.' });
    }

    const status = error.statusCode ?? 500;
    const message = status >= 500 ? 'The server could not complete this request.' : error.message;
    return reply.code(status).send({ message });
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

  // Two writes to the same parent must not overwrite each other's folder order.
  let lastWrite = Promise.resolve();
  function write<T>(operation: () => Promise<T>) {
    const result = lastWrite.then(operation);
    lastWrite = result.then(() => {}, () => {});
    return result;
  }

  app.post('/api/folders', async (request, reply) => {
    const input = folderInput.safeParse(request.body);
    if (!input.success) {
      throw new RequestError(400, 'Enter a title of up to 200 characters and choose a valid parent folder.');
    }

    const { title, parent } = input.data;
    const path = await write(() => createFolder(directory, parent, title));
    return reply.code(201).send({ path });
  });

  app.patch<PathRoute>('/api/folders/*', async request => {
    const path = request.params['*'].split('/');
    const input = folderInput.pick({ title: true }).safeParse(request.body);
    if (!input.success) throw new RequestError(400, 'Enter a title of up to 200 characters.');

    const renamed = await write(() => renameFolder(directory, path, input.data.title));
    return { path: renamed };
  });

  app.delete<PathRoute>('/api/folders/*', async (request, reply) => {
    const path = request.params['*'].split('/');
    await write(() => moveToTrash(directory, path, 'folder'));
    return reply.code(204).send();
  });

  app.delete<PathRoute>('/api/pages/*', async (request, reply) => {
    const path = request.params['*'].split('/');
    await write(() => moveToTrash(directory, path, 'page'));
    return reply.code(204).send();
  });

  app.post('/api/preview', async request => {
    const input = previewInput.safeParse(request.body);
    if (!input.success) throw new RequestError(400, 'Choose a valid folder and provide Markdown.');

    const { directory: folder, markdown } = input.data;
    if (Buffer.byteLength(markdown) > maxMarkdown) {
      throw new RequestError(413, 'Markdown files are limited to 2 MB.');
    }

    const names = await imageNames(directory, folder);
    const { title, body } = readMarkdown(markdown);
    const rendered = await renderMarkdown(body, pageImages(folder, names));
    return { title, ...rendered };
  });

  app.post('/api/pages', async request => {
    const input = pageInput.safeParse(request.body);
    if (!input.success) {
      throw new RequestError(400, 'Choose a folder and enter a page title of up to 200 characters.');
    }

    const { directory: folder, pages, checkOnly } = input.data;
    return write(() => createPage(directory, folder, pages[0], checkOnly));
  });

  app.put<PathRoute>('/api/pages/*', async request => {
    const path = request.params['*'].split('/');
    if (!isPagePath(path)) throw new RequestError(400, 'Invalid page path.');

    const input = editInput.safeParse(request.body);
    if (!input.success) {
      throw new RequestError(400, 'Edit one page with a title of up to 200 characters.');
    }

    const { pages, checkOnly } = input.data;
    return write(() => editPage(directory, path, pages[0], checkOnly));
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
