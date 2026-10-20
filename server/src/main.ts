import { createServer } from 'node:http';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { createApp } from './app.js';
import { protectLibrary } from './auth.js';
import { createSessions } from './sessions.js';
import { mountedDirectories } from './storage/mounts.js';

const require = createRequire(import.meta.url);
const next: typeof import('next').default = require('next');

if (existsSync('.env')) process.loadEnvFile('.env');
const directory = resolve(process.env.SHEAF_DATA_DIR ?? 'data');
const configDir = resolve(process.env.SHEAF_CONFIG_DIR ?? join(dirname(directory), '.sheaf'));
const sessions = createSessions(configDir, process.env);
const mounts = process.env.SHEAF_DOCKER === '1' ? await mountedDirectories(configDir) : undefined;
const host = process.env.SHEAF_HOST ?? '127.0.0.1';
const port = Number(process.env.PORT ?? 8080);

const production = process.argv.includes('--production') || process.env.NODE_ENV === 'production';
const frontend = next({ dev: !production, dir: resolve('web'), port, hostname: host });
await frontend.prepare();
const servePage = frontend.getRequestHandler();

const app = await createApp(directory, {
  serverFactory(serveApi) {
    return createServer((request, response) => {
      const path = request.url?.split('?')[0] ?? '/';
      if (path === '/login' || path === '/api' || path.startsWith('/api/') || path.startsWith('/files/')) {
        serveApi(request, response);
        return;
      }

      response.setHeader('X-Content-Type-Options', 'nosniff');
      response.setHeader('X-Frame-Options', 'DENY');
      if (!sessions.isSignedIn(request.headers.cookie)) {
        response.setHeader('Cache-Control', 'no-store');
        response.writeHead(303, { Location: '/login' });
        response.end();
        return;
      }
      servePage(request, response).catch(() => {
        if (!response.headersSent) response.writeHead(500);
        response.end();
      });
    });
  },
}, { configDir, mounts });

protectLibrary(app, sessions);
await app.listen({ host, port });

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, async () => {
    await app.close();
    await frontend.close();
  });
}
