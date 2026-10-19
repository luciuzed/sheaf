import { mkdir, readdir, rename } from 'node:fs/promises';
import { join } from 'node:path';
import { afterEach, expect, test, vi } from 'vitest';
import { parseSetCookie } from 'cookie';
import { protectLibrary } from '../src/auth.js';
import { createSessions } from '../src/sessions.js';
import { libraryDirectory, openLibrary } from './library.js';

const env = { SHEAF_ADMIN_USERNAME: 'owner', SHEAF_ADMIN_PASSWORD: 'test-only' };
const admin = { username: 'owner', password: 'test-only', remember: true };
const headers = { 'X-Sheaf': '1' };

afterEach(() => {
  vi.useRealTimers();
});

function requestCookie(setCookie?: string) {
  if (!setCookie) throw new Error('Login did not issue a cookie');
  const { name, value } = parseSetCookie(setCookie);
  return name + '=' + value;
}

async function setup() {
  const { app, root } = await openLibrary();
  const folder = join(root, 'config');
  protectLibrary(app, createSessions(folder, env));

  function login(payload = admin) {
    return app.inject({ method: 'POST', url: '/api/login', headers, payload });
  }

  return { app, folder, login };
}

test('an empty password stops startup', () => {
  expect(() => createSessions('.', { ...env, SHEAF_ADMIN_PASSWORD: '' })).toThrow('SHEAF_ADMIN_PASSWORD');
});

test('visitors can open the login page and health check only', async () => {
  const { app } = await setup();
  expect((await app.inject('/login')).statusCode).toBe(200);
  expect((await app.inject('/api/health')).statusCode).toBe(200);
  for (const url of ['/api/tree', '/api/guide', '/api/pages/test', '/api/search', '/api/settings/library', '/files/map.png']) {
    const response = await app.inject(url);
    expect(response.statusCode, url).toBe(401);
  }
});

test('unauthenticated writes are blocked even with the app header', async () => {
  const { app } = await setup();
  const response = await app.inject({ method: 'POST', url: '/api/folders', headers, payload: { title: 'Notes' } });
  expect(response.statusCode).toBe(401);
});

test('login requires the app header', async () => {
  const { app } = await setup();
  const response = await app.inject({ method: 'POST', url: '/api/login' });
  expect(response.statusCode).toBe(403);
});

test('a rejected password leaves the settings folder untouched', async () => {
  const folder = await libraryDirectory();
  const sessions = createSessions(folder, env);
  const cookie = sessions.login({ ...admin, password: 'wrong' });

  expect(cookie).toBeUndefined();
  expect(await readdir(folder)).toEqual([]);
});

test('a twenty-first login retires only the oldest session', async () => {
  const folder = await libraryDirectory();
  const sessions = createSessions(folder, env);
  const first = requestCookie(sessions.login(admin));
  const second = requestCookie(sessions.login(admin));
  for (let count = 3; count <= 20; count++) sessions.login(admin);
  expect(sessions.isSignedIn(first)).toBe(true);

  const latest = requestCookie(sessions.login(admin));
  expect(sessions.isSignedIn(first)).toBe(false);
  expect(sessions.isSignedIn(second)).toBe(true);
  expect(sessions.isSignedIn(latest)).toBe(true);
});

test('five failed attempts block login until ten minutes have passed', async () => {
  const { login } = await setup();
  vi.useFakeTimers({ toFake: ['Date'] });
  for (let attempt = 0; attempt < 5; attempt++) {
    const denied = await login({ ...admin, password: 'wrong' });
    expect(denied.statusCode).toBe(401);
  }
  vi.advanceTimersByTime(10 * 60 * 1000 - 1);
  const limited = await login();
  expect(limited.statusCode).toBe(429);
  expect(limited.headers['retry-after']).toBe('1');

  vi.advanceTimersByTime(1);
  const allowed = await login();
  expect(allowed.statusCode).toBe(204);
});

test('remembered sessions survive restart with a seven-day cookie', async () => {
  const { login, folder } = await setup();
  const response = await login();
  const cookie = response.cookies[0];
  expect(cookie.httpOnly).toBe(true);
  expect(cookie.sameSite).toBe('Lax');
  expect(cookie.maxAge).toBe(604800);

  const restarted = createSessions(folder, env);
  const header = cookie.name + '=' + cookie.value;
  expect(restarted.isSignedIn(header)).toBe(true);
});

test.each([
  { remember: false, hours: 12 },
  { remember: true, hours: 168 },
])('server rejects the cookie at exactly $hours hours', async ({ remember, hours }) => {
  const folder = await libraryDirectory();
  const sessions = createSessions(folder, env);
  vi.useFakeTimers({ toFake: ['Date'] });
  const cookie = requestCookie(sessions.login({ ...admin, remember }));

  vi.advanceTimersByTime(hours * 60 * 60 * 1000 - 1);
  expect(sessions.isSignedIn(cookie)).toBe(true);
  vi.advanceTimersByTime(1);
  expect(sessions.isSignedIn(cookie)).toBe(false);
});

test('failed logout keeps the session active and leaves no temporary file', async () => {
  const folder = await libraryDirectory();
  const sessions = createSessions(folder, env);
  const cookie = requestCookie(sessions.login(admin));
  const file = join(folder, 'sessions.json');
  await rename(file, join(folder, 'backup'));
  await mkdir(file);

  expect(() => sessions.logout(cookie)).toThrow();
  expect(sessions.isSignedIn(cookie)).toBe(true);
  expect((await readdir(folder)).sort()).toEqual(['backup', 'sessions.json']);
});

test('changing the password invalidates existing cookies', async () => {
  const { login, folder } = await setup();
  const response = await login();
  const cookie = response.cookies[0];
  const updated = createSessions(folder, { ...env, SHEAF_ADMIN_PASSWORD: 'changed' });
  expect(updated.isSignedIn(cookie.name + '=' + cookie.value)).toBe(false);
});

test('HTTPS mode issues a secure host-only cookie', async () => {
  const folder = await libraryDirectory();
  const sessions = createSessions(folder, { ...env, SHEAF_SECURE_COOKIE: 'true' });
  const cookie = sessions.login(admin);
  expect(cookie).toMatch(/^__Host-sheaf=/);
  expect(cookie).toContain('Secure');
});

test('signing in again rotates the session token', async () => {
  const folder = await libraryDirectory();
  const sessions = createSessions(folder, env);
  const first = requestCookie(sessions.login(admin));
  const second = requestCookie(sessions.login(admin, first));
  expect(sessions.isSignedIn(first)).toBe(false);
  expect(sessions.isSignedIn(second)).toBe(true);
});

test('signing out revokes the current browser session', async () => {
  const { app, login } = await setup();
  const response = await login({ ...admin, remember: false });
  const cookie = response.cookies[0];
  expect(cookie.maxAge).toBeUndefined();
  const cookies = { [cookie.name]: cookie.value };
  const before = await app.inject({ url: '/api/tree', cookies });
  expect(before.statusCode).toBe(200);
  const logout = await app.inject({ method: 'POST', url: '/api/logout', cookies, headers });
  expect(logout.statusCode).toBe(204);
  const after = await app.inject({ url: '/api/tree', cookies });
  expect(after.statusCode).toBe(401);
});
