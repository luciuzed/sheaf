import { resolve } from 'node:path';
import { createApp } from './app.js';

const directory = resolve(process.env.SHEAF_DATA_DIR ?? 'data');
const host = process.env.SHEAF_HOST ?? '127.0.0.1';
const port = Number(process.env.PORT ?? 8080);

const app = await createApp(directory);
await app.listen({ host, port });

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, async () => {
    await app.close();
  });
}
