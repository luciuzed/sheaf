import { readFileSync } from 'node:fs';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { Sessions } from './sessions.js';

const loginInput = z.object({
  username: z.string(),
  password: z.string(),
  remember: z.boolean().default(true),
});

const maxFailures = 5;
const loginWindowMs = 10 * 60 * 1000;
const publicRoutes = new Set(['/api/health', '/login', '/api/login']);

export function protectLibrary(app: FastifyInstance, sessions: Sessions) {
  // Keep the sign-in page self-contained while the app assets require a session.
  const web = new URL('../../web/', import.meta.url);
  const theme = readFileSync(new URL('app/theme.css', web), 'utf8');
  const font = import.meta.resolve('@fontsource-variable/dm-sans/files/dm-sans-latin-wght-normal.woff2');
  const page = readFileSync(new URL('login.html', web), 'utf8')
    .replace('/* shared theme */', theme)
    .replace('DM_SANS_FONT', readFileSync(new URL(font), 'base64'));
  const failures = new Map<string, { count: number; resetAt: number }>();

  function clearExpiredFailures(now: number) {
    for (const [ip, failure] of failures) {
      if (failure.resetAt <= now) failures.delete(ip);
    }
  }

  app.addHook('onRequest', async (request, reply) => {
    reply.header('X-Frame-Options', 'DENY');
    const route = request.routeOptions.url;
    if (route && publicRoutes.has(route)) return;
    if (!sessions.isSignedIn(request.headers.cookie)) {
      return reply.code(401).send({ message: 'Sign in to access Sheaf.' });
    }
  });

  app.get('/login', async (request, reply) => {
    if (sessions.isSignedIn(request.headers.cookie)) return reply.redirect('/');
    reply.header('Referrer-Policy', 'no-referrer');
    return reply.type('text/html; charset=utf-8').send(page);
  });

  app.post('/api/login', { bodyLimit: 16 * 1024 }, async (request, reply) => {
    const now = Date.now();
    clearExpiredFailures(now);
    const failed = failures.get(request.ip) ?? { count: 0, resetAt: now + loginWindowMs };
    if (failed.count >= maxFailures) {
      reply.header('Retry-After', Math.ceil((failed.resetAt - now) / 1000));
      return reply.code(429).send({ message: 'Too many attempts. Try again in a few minutes.' });
    }

    const input = loginInput.safeParse(request.body);
    if (!input.success) return reply.code(400).send({ message: 'Enter your username and password.' });

    const cookie = sessions.login(input.data, request.headers.cookie);
    if (!cookie) {
      failed.count++;
      failures.set(request.ip, failed);
      return reply.code(401).send({ message: 'Incorrect username or password.' });
    }

    failures.delete(request.ip);
    return reply.header('Set-Cookie', cookie).code(204).send();
  });

  app.post('/api/logout', async (request, reply) => {
    const cookie = sessions.logout(request.headers.cookie);
    return reply.header('Set-Cookie', cookie).code(204).send();
  });
}
