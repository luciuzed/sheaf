import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseCookie, stringifySetCookie } from 'cookie';
import { z } from 'zod';

const rememberedSeconds = 7 * 24 * 60 * 60;
const browserSeconds = 12 * 60 * 60;
const maxSessions = 20;
const savedSessions = z.array(z.object({ id: z.string(), expires: z.number() }));
type SessionList = z.infer<typeof savedSessions>;
type Login = { username: string; password: string; remember: boolean };

function credentialDigest(username: string, password: string) {
  return createHash('sha256').update(JSON.stringify([username, password])).digest();
}

function adminDigest(env: NodeJS.ProcessEnv) {
  const username = env.SHEAF_ADMIN_USERNAME?.trim();
  const password = env.SHEAF_ADMIN_PASSWORD;
  if (!username || !password?.trim()) {
    throw new Error('Set SHEAF_ADMIN_USERNAME and SHEAF_ADMIN_PASSWORD in Compose or .env before starting Sheaf.');
  }

  return credentialDigest(username, password);
}

function readSessions(file: string): SessionList {
  try {
    return savedSessions.parse(JSON.parse(readFileSync(file, 'utf8')));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return [];
    throw error;
  }
}

// Keep the old session list until the replacement is complete.
function writeSessions(folder: string, file: string, sessions: SessionList) {
  mkdirSync(folder, { recursive: true });
  const temporary = join(folder, '.sessions-' + randomBytes(12).toString('hex'));
  try {
    writeFileSync(temporary, JSON.stringify(sessions), { flag: 'wx', mode: 0o600 });
    renameSync(temporary, file);
  } catch (error) {
    // An exclusive create can fail before we own the temporary file.
    const { code, syscall } = error as NodeJS.ErrnoException;
    if (syscall !== 'open' || code !== 'EEXIST') rmSync(temporary, { force: true });
    throw error;
  }
}

export function createSessions(folder: string, env: NodeJS.ProcessEnv) {
  const admin = adminDigest(env);
  const secure = env.SHEAF_SECURE_COOKIE === 'true';
  const name = secure ? '__Host-sheaf' : 'sheaf_session';
  const cookie = { name, path: '/', httpOnly: true, sameSite: 'lax' as const, secure };
  const file = join(folder, 'sessions.json');
  let sessions = readSessions(file);

  function save(next: SessionList) {
    writeSessions(folder, file, next);
    sessions = next;
  }

  // A change to either credential invalidates every previously issued cookie.
  function sessionId(token: string) {
    return createHmac('sha256', admin).update(token).digest('hex');
  }

  function currentId(header = '') {
    const token = parseCookie(header)[name];
    if (token) return sessionId(token);
  }

  function isSignedIn(header?: string) {
    const id = currentId(header);
    if (!id) return false;
    const now = Date.now();
    return sessions.some(session => session.id === id && session.expires > now);
  }

  function otherActiveSessions(header?: string) {
    const id = currentId(header);
    const now = Date.now();
    return sessions.filter(session => session.id !== id && session.expires > now);
  }

  function login(input: Login, header?: string) {
    const { username, password, remember } = input;
    if (!timingSafeEqual(admin, credentialDigest(username, password))) return;

    const token = randomBytes(32).toString('hex');
    const lifetime = remember ? rememberedSeconds : browserSeconds;
    const next = otherActiveSessions(header);
    next.push({ id: sessionId(token), expires: Date.now() + lifetime * 1000 });
    save(next.slice(-maxSessions));

    return stringifySetCookie({ ...cookie, value: token, maxAge: remember ? lifetime : undefined });
  }

  function logout(header?: string) {
    save(otherActiveSessions(header));
    return stringifySetCookie({ ...cookie, value: '', maxAge: 0 });
  }

  return { isSignedIn, login, logout };
}

export type Sessions = ReturnType<typeof createSessions>;
