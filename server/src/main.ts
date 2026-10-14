import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { createApp } from './app.js';

const require = createRequire(import.meta.url);
const next: typeof import('next').default = require('next');

const directory = resolve(process.env.SHEAF_DATA_DIR ?? 'data');
const host = process.env.SHEAF_HOST ?? '127.0.0.1';
const port = Number(process.env.PORT ?? 8080);

const production = process.argv.includes('--production') || process.env.NODE_ENV === 'production';
const frontend = next({ dev: !production, dir: resolve('web'), port, hostname: 'localhost' });
await frontend.prepare();
const servePage = frontend.getRequestHandler();

const app = await createApp(directory, {
  serverFactory(serveApi) {
    return createServer((request, response) => {
      const path = request.url?.split('?')[0] ?? '/';
      if (path === '/api' || path.startsWith('/api/') || path.startsWith('/files/')) {
        serveApi(request, response);
        return;
      }

      response.setHeader('X-Content-Type-Options', 'nosniff');
      servePage(request, response).catch(() => {
        if (!response.headersSent) response.writeHead(500);
        response.end();
      });
    });
  },
});

await app.listen({ host, port });

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, async () => {
    await app.close();
    await frontend.close();
  });
}
