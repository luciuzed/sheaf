import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import { openLibrary } from './library.js';

type Upload = {
  key: string;
  body: string | Uint8Array;
  decision?: 'keep' | 'replace';
};

async function setup() {
  const { app, directory } = await openLibrary();
  const folder = join(directory, 'guides');
  await mkdir(folder);

  async function upload(files: Upload[], checkOnly = false, imageDecisions = {}) {
    const form = new FormData();
    const markdown = files.filter(file => file.key.endsWith('.md'));
    const pages = markdown.map(({ key, decision }) => ({ key, decision }));
    form.append('submission', JSON.stringify({ directory: ['guides'], pages, checkOnly, imageDecisions }));
    for (const file of files) form.append('file', new Blob([file.body]), file.key);

    const request = new Request('http://localhost', { method: 'POST', body: form });
    return app.inject({
      method: 'POST',
      url: '/api/pages',
      headers: { 'X-Sheaf': '1', 'content-type': request.headers.get('content-type')! },
      payload: Buffer.from(await request.arrayBuffer()),
    });
  }

  return { folder, upload };
}

test('checking files suggests titles without writing anything', async () => {
  const { folder, upload } = await setup();
  const response = await upload([
    { key: 'one.md', body: '---\ntitle: First\n---\n# Other' },
    { key: 'two.md', body: '# Second' },
    { key: 'last-page.md', body: 'Notes' },
  ], true);

  const { pages } = response.json();
  expect(pages[0].title).toBe('First');
  expect(pages[1].title).toBe('Second');
  expect(pages[2].title).toBe('Last Page');
  expect(await readdir(folder)).toEqual([]);
});

test('a conflict holds back the batch until replacement is confirmed', async () => {
  const { folder, upload } = await setup();
  const original = join(folder, 'intro.md');
  await writeFile(original, 'Original');
  const intro = { key: 'start.md', body: '# Intro\n\nUpdated' };
  const notes = { key: 'notes.md', body: 'Notes' };

  const response = await upload([notes, intro]);
  expect(response.json().conflicts[0].canReplace).toBe(true);
  expect(await readdir(folder)).toEqual(['intro.md']);
  expect(await readFile(original, 'utf8')).toBe('Original');

  const saved = await upload([notes, { ...intro, decision: 'replace' }]);
  expect(saved.json().saved).toBe(true);
  expect(await readFile(original, 'utf8')).toBe('---\ntitle: Intro\n---\n\nUpdated');
  expect(await readdir(folder)).toContain('notes.md');
});

test('keeping both gives duplicate titles separate filenames', async () => {
  const { folder, upload } = await setup();
  await upload([
    { key: 'first.md', body: '# Intro\nFirst' },
    { key: 'second.md', body: '# Intro\nSecond', decision: 'keep' },
  ]);

  expect(await readFile(join(folder, 'intro.md'), 'utf8')).toContain('First');
  expect(await readFile(join(folder, 'intro-2.md'), 'utf8')).toContain('Second');
});

test('invalid UTF-8 stops the entire upload', async () => {
  const { folder, upload } = await setup();
  const response = await upload([
    { key: 'notes.md', body: 'Hello' },
    { key: 'broken.md', body: new Uint8Array([255]) },
  ]);

  expect(response.json().errors[0].file).toBe('broken.md');
  expect(await readdir(folder)).toEqual([]);
});

test('a failed folder update restores replaced pages', async () => {
  const { folder, upload } = await setup();
  await mkdir(join(folder, '_meta.json'));
  const original = join(folder, 'intro.md');
  await writeFile(original, 'Original');

  const response = await upload([
    { key: 'intro.md', body: 'Updated', decision: 'replace' },
    { key: 'new.md', body: 'New' },
  ]);

  expect(response.statusCode).toBe(409);
  expect(await readFile(original, 'utf8')).toBe('Original');
  expect(await readdir(folder)).not.toContain('new.md');
});

const logo = { key: 'logo.svg', body: '<svg xmlns="http://www.w3.org/2000/svg"/>' };

test('an upload can rename an image that would be hidden on disk', async () => {
  const { folder, upload } = await setup();
  await upload([
    { key: 'intro.md', body: '![Map](_map.svg)' },
    { key: '_map.svg', body: logo.body },
  ]);

  expect(await readFile(join(folder, 'map.svg'), 'utf8')).toBe(logo.body);
  expect(await readFile(join(folder, 'intro.md'), 'utf8')).toContain('![Map](<map.svg>)');
});

test('upload filenames cannot include folders', async () => {
  const { upload } = await setup();
  const result = await upload([{ key: 'notes/intro.md', body: 'Hello' }]);
  expect(result.statusCode).toBe(400);
});

test('image errors use the original lines before title removal', async () => {
  const { folder, upload } = await setup();
  const body = '# Setup\n\nText\n![Missing](map.png)\n![](https://example.org/icon.png)';
  const response = await upload([{ key: 'setup.md', body }]);

  expect(response.json().errors[0].line).toBe(4);
  expect(response.json().errors[1].line).toBe(5);
  expect(await readdir(folder)).toEqual([]);
});

test('a reference in a callout points to the usage after front matter', async () => {
  const { upload } = await setup();
  const body = '---\ntitle: Setup\n---\n\n> [!NOTE]\n> ![Map][map]\n\n[map]: map.png';
  const response = await upload([{ key: 'setup.md', body }], true);

  expect(response.json().errors[0].line).toBe(6);
});

test('checking a valid attachment writes nothing', async () => {
  const { folder, upload } = await setup();
  const page = { key: 'intro.md', body: '![](./LOGO.svg)' };
  const response = await upload([page, logo], true);

  expect(response.json().errors).toEqual([]);
  expect(response.json().warnings).toEqual([]);
  expect(await readdir(folder)).toEqual([]);
});

test('code examples do not count as image references', async () => {
  const { upload } = await setup();
  const page = { key: 'intro.md', body: '    ![](logo.svg)' };
  const response = await upload([page, logo], true);

  expect(response.json().errors).toEqual([]);
  expect(response.json().warnings[0].file).toBe('logo.svg');
});

test('a renamed text file cannot pass as a PNG', async () => {
  const { upload } = await setup();
  const page = { key: 'intro.md', body: 'Intro' };
  const response = await upload([page, { key: 'photo.png', body: 'Text' }]);

  expect(response.json().saved).toBe(false);
  expect(response.json().errors[0].file).toBe('photo.png');
});

test('an image already in the folder can be reused', async () => {
  const { folder, upload } = await setup();
  await writeFile(join(folder, logo.key), logo.body);
  const response = await upload([{ key: 'intro.md', body: '![](logo.svg)' }]);

  expect(response.json().saved).toBe(true);
});

test('renamed images keep their captions and leave code samples alone', async () => {
  const { folder, upload } = await setup();
  const body = '![Map][pic]\n\n[pic]: <City Map.svg> "Downtown"\n\n    ![](<City Map.svg>)';
  const image = { key: 'City Map.svg', body: logo.body };
  const result = await upload([{ key: 'maps.md', body }, image]);

  expect(result.json().saved).toBe(true);
  const markdown = await readFile(join(folder, 'maps.md'), 'utf8');
  expect(markdown).toContain('![Map](<city-map.svg> "Downtown")');
  expect(markdown).toContain('    ![](<City Map.svg>)');
  expect(await readFile(join(folder, 'city-map.svg'), 'utf8')).toBe(logo.body);
});

const intro = { key: 'intro.md', body: '![](logo.svg)' };
const oldLogo = '<svg xmlns="http://www.w3.org/2000/svg" width="32"/>';

test('a different image with the same name needs a decision', async () => {
  const { folder, upload } = await setup();
  await writeFile(join(folder, 'logo.svg'), oldLogo);

  const result = await upload([intro, logo]);

  expect(result.json().conflicts[0].kind).toBe('image');
  expect(await readFile(join(folder, 'logo.svg'), 'utf8')).toBe(oldLogo);
  expect(await readdir(folder)).toEqual(['logo.svg']);
});

test('renaming the upload leaves the original image in place', async () => {
  const { folder, upload } = await setup();
  await writeFile(join(folder, 'logo.svg'), oldLogo);

  await upload([intro, logo], false, { 'logo.svg': 'rename' });

  expect(await readFile(join(folder, 'logo.svg'), 'utf8')).toBe(oldLogo);
  expect(await readFile(join(folder, 'logo-2.svg'), 'utf8')).toBe(logo.body);
  expect(await readFile(join(folder, 'intro.md'), 'utf8')).toContain('logo-2.svg');
});

test('replacing an image keeps its URL', async () => {
  const { folder, upload } = await setup();
  await writeFile(join(folder, 'logo.svg'), oldLogo);

  await upload([intro, logo], false, { 'logo.svg': 'replace' });

  expect(await readFile(join(folder, 'logo.svg'), 'utf8')).toBe(logo.body);
  expect(await readFile(join(folder, 'intro.md'), 'utf8')).toContain('![](logo.svg)');
});

test('a failed page save restores the previous image', async () => {
  const { folder, upload } = await setup();
  await mkdir(join(folder, '_meta.json'));
  await writeFile(join(folder, 'logo.svg'), oldLogo);

  const result = await upload([intro, logo], false, { 'logo.svg': 'replace' });

  expect(result.statusCode).toBe(409);
  expect(await readFile(join(folder, 'logo.svg'), 'utf8')).toBe(oldLogo);
});
