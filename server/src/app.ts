import { opendir, readFile } from 'node:fs/promises';
import multipart from '@fastify/multipart';
import Fastify, { type FastifyServerOptions } from 'fastify';
import { z } from 'zod';
import { createLibrary, type LibraryOptions } from './storage/library.js';
import { RequestError } from './errors.js';
import { readMarkdown } from './markdown/front-matter.js';
import { imageType } from './markdown/images.js';
import { renderMarkdown } from './markdown/renderer.js';
import { imageNames, isFolderPath, isPagePath, isReadOnly, maxImage, maxMarkdown, readImage, readPage, readTree } from './storage/index.js';
import { isImageName } from './storage/names.js';
import { createFolder, renameFolder } from './storage/folders.js';
import { moveToTrash } from './storage/trash.js';
import { readSubmission } from './uploads.js';
import { createPages, editPage } from './storage/pages.js';

type PathRoute = { Params: { '*': string } };

const folderPath = z.string().trim().min(1).max(1024);
const libraryInput = z.object({ directory: folderPath });
const searchQuery = z.string().trim().max(200);
const titleSchema = z.string().trim().min(1).max(200);
const folderInput = z.object({
  title: titleSchema,
  parent: z.array(z.string()).max(2).default([]),
});

const previewInput = z.object({
  images: z.array(z.string()).max(60).default([]),
  directory: z.array(z.string()).refine(isFolderPath).default([]),
  markdown: z.string(),
});

function pageImages(folder: string[], names: string[]) {
  const urls = new Map<string, string>();
  for (const name of names) {
    const path = [...folder, name].map(encodeURIComponent).join('/');
    urls.set(name.toLowerCase(), '/files/' + path);
  }
  return (name: string) => urls.get(name.toLowerCase());
}

export async function createApp(
  base: string,
  options: FastifyServerOptions = {},
  libraryOptions: LibraryOptions = {},
) {
  const library = await createLibrary(base, libraryOptions);
  const app = Fastify({ bodyLimit: 5 * 1024 * 1024, ...options });

  await app.register(multipart, {
    preservePath: true,
    limits: { files: 60, fields: 1, fileSize: maxImage, fieldSize: 5 * maxMarkdown, parts: 62 },
  });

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
      const folder = await opendir(library.directory);
      await folder.close();
    } catch {
      return reply.code(503).send({ message: 'Cannot open the Markdown folder.' });
    }

    return { status: 'ok' };
  });

  app.get('/api/guide', async () => {
    const source = new URL('../../docs/format-guide.txt', import.meta.url);
    const text = await readFile(source, 'utf8');
    const { html, headings } = await renderMarkdown(text);
    return { text, html, headings };
  });

  app.get('/api/tree', async (_request, reply) => {
    try {
      return await inOrder(async directory => ({
        items: await readTree(directory),
        readOnly: await isReadOnly(directory),
      }));
    } catch {
      return reply.code(503).send({ message: 'Cannot read the Markdown folder.' });
    }
  });

  // Readers shouldn't see a batch halfway through a save or rollback.
  let lastOperation = Promise.resolve();
  function inOrder<T>(operation: (directory: string) => Promise<T>) {
    const result = lastOperation.then(() => operation(library.directory));
    lastOperation = result.then(() => {}, () => {});
    return result;
  }

  app.get<{ Querystring: { browse?: string } }>('/api/settings/library', async request => {
    const settings = library.settings();
    const path = folderPath.safeParse(request.query.browse ?? settings.directory);
    if (!path.success) throw new RequestError(400, 'Choose a folder to browse.');

    try {
      const folders = await library.browse(path.data);
      return { ...settings, folders };
    } catch (error) {
      if (request.query.browse !== undefined) throw error;
      // Keep the picker usable if the selected folder disappeared while the app was open.
      const warning = 'The current folder is unavailable. Choose another shared folder.';
      return { ...settings, folders: settings.mounts, warning };
    }
  });

  app.put('/api/settings/library', async request => {
    const input = libraryInput.safeParse(request.body);
    if (!input.success) throw new RequestError(400, 'Enter a folder path of up to 1024 characters.');

    return inOrder(() => library.change(input.data.directory));
  });

  app.get<{ Querystring: { q?: string } }>('/api/search', async request => {
    const query = searchQuery.safeParse(request.query.q ?? '');
    if (!query.success) throw new RequestError(400, 'Enter a search term of up to 200 characters.');
    if (!query.data) return { results: [] };

    return inOrder(async () => {
      // Also catch edits made directly in the Markdown folder.
      const search = library.search;
      await search.refresh();
      return { results: search.find(query.data) };
    });
  });

  app.post('/api/folders', async (request, reply) => {
    const input = folderInput.safeParse(request.body);
    if (!input.success) {
      throw new RequestError(400, 'Enter a title of up to 200 characters and choose a valid parent folder.');
    }

    const { title, parent } = input.data;
    const path = await inOrder(directory => createFolder(directory, parent, title));
    return reply.code(201).send({ path });
  });

  app.patch<PathRoute>('/api/folders/*', async request => {
    const path = request.params['*'].split('/');
    const input = folderInput.pick({ title: true }).safeParse(request.body);
    if (!input.success) throw new RequestError(400, 'Enter a title of up to 200 characters.');

    const renamed = await inOrder(directory => renameFolder(directory, path, input.data.title));
    return { path: renamed };
  });

  app.delete<PathRoute>('/api/folders/*', async (request, reply) => {
    const path = request.params['*'].split('/');
    await inOrder(directory => moveToTrash(directory, path, 'folder'));
    return reply.code(204).send();
  });

  app.delete<PathRoute>('/api/pages/*', async (request, reply) => {
    const path = request.params['*'].split('/');
    await inOrder(directory => moveToTrash(directory, path, 'page'));
    return reply.code(204).send();
  });

  app.post('/api/preview', async request => {
    const input = previewInput.safeParse(request.body);
    if (!input.success) throw new RequestError(400, 'Choose a valid folder and provide Markdown.');

    const { directory: folder, markdown } = input.data;
    if (Buffer.byteLength(markdown) > maxMarkdown) {
      throw new RequestError(413, 'Markdown files are limited to 2 MB.');
    }

    const names = await inOrder(directory => imageNames(directory, folder));
    const { title, body } = readMarkdown(markdown);
    const stored = pageImages(folder, names);
    const local = new Map<string, string>();
    for (const name of input.data.images) {
      if (isImageName(name)) local.set(name.toLowerCase(), '/preview-image/' + encodeURIComponent(name));
    }
    const rendered = await renderMarkdown(body, name => local.get(name.toLowerCase()) ?? stored(name));
    return { title, ...rendered };
  });

  app.post('/api/pages', async request => {
    const submission = await readSubmission(request);
    return inOrder(directory => createPages(directory, submission));
  });

  app.put<PathRoute>('/api/pages/*', async request => {
    const path = request.params['*'].split('/');
    if (!isPagePath(path)) throw new RequestError(400, 'Invalid page path.');

    const submission = await readSubmission(request, true);
    return inOrder(directory => editPage(directory, path, submission));
  });

  app.get<PathRoute>('/api/pages/*', async (request, reply) => {
    const parts = request.params['*'].split('/');
    if (!isPagePath(parts)) {
      return reply.code(400).send({ message: 'Invalid page path.' });
    }

    const folder = parts.slice(0, -1);
    let result;
    try {
      result = await inOrder(async directory => {
        const page = await readPage(directory, parts);
        if (page) return { page, names: await imageNames(directory, folder) };
      });
    } catch {
      return reply.code(503).send({ message: 'Cannot read the Markdown page.' });
    }

    if (!result) return reply.code(404).send({ message: 'Page not found.' });
    const { page, names } = result;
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
      bytes = await inOrder(directory => readImage(directory, folder, name));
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
