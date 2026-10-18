import { hash } from 'node:crypto';
import MiniSearch from 'minisearch';
import { searchSections } from '../markdown/renderer.js';
import { readTree, type PageSummary, type TreeItem } from '../storage/index.js';
import { snippet } from './snippet.js';

type Page = {
  title: string;
  path: string[];
  location: string[];
};

type Section = {
  id: string;
  key: string;
  page: Page;
  title: string;
  heading: string;
  anchor: string;
  body: string;
};

type IndexedPage = {
  page: Page;
  digest: string;
  ids: string[];
};

const limit = 15;

function result(section: Section, query: string, terms: string[]) {
  const { page, heading, anchor, body } = section;
  const words = [...query.split(/\s+/), ...terms];
  const lower = body.toLowerCase();
  const inBody = words.some(word => lower.includes(word.toLowerCase()));
  let context = body;
  if (!inBody) context = [heading || page.title, body].filter(Boolean).join(' · ');

  return { ...page, heading, anchor, snippet: snippet(context, query, terms) };
}

export type SearchHit = ReturnType<typeof result>;

export function createSearch(directory: string) {
  const index = new MiniSearch<Section>({
    fields: ['title', 'heading', 'body'],
    searchOptions: {
      boost: { title: 4, heading: 2 },
      prefix: true,
      fuzzy: word => word.length >= 4 ? 0.2 : false,
    },
  });
  const pages = new Map<string, IndexedPage>();
  const sections = new Map<string, Section>();

  function remove(key: string) {
    const previous = pages.get(key);
    if (!previous) return;
    for (const id of previous.ids) {
      index.discard(id);
      sections.delete(id);
    }
    pages.delete(key);
  }

  function add(page: Page, body: string, digest: string) {
    const key = page.path.join('/');
    const ids = [];
    for (const [position, section] of searchSections(body).entries()) {
      const id = key + ':' + position;
      const document = {
        id, key, page,
        title: position === 0 ? page.title : '',
        heading: section.heading,
        anchor: section.anchor,
        body: section.text,
      };
      index.add(document);
      sections.set(id, document);
      ids.push(id);
    }
    pages.set(key, { page, digest, ids });
  }

  async function refresh() {
    const changed = new Map<PageSummary, { body: string; digest: string }>();
    const missing = new Set(pages.keys());

    // Reading the tree already opens each page to find its title.
    const tree = await readTree(directory, (summary, body) => {
      const key = summary.path.join('/');
      missing.delete(key);
      const previous = pages.get(key);
      const digest = hash('sha256', body);
      if (previous && previous.digest === digest && previous.page.title === summary.title) return;
      changed.set(summary, { body, digest });
    });

    for (const key of missing) remove(key);

    function visit(items: TreeItem[], location: string[]) {
      for (const item of items) {
        if (item.kind === 'folder') {
          visit(item.children, [...location, item.title]);
          continue;
        }
        const key = item.path.join('/');
        const update = changed.get(item);
        if (update) {
          remove(key);
          const page = { title: item.title, path: item.path, location };
          add(page, update.body, update.digest);
        } else {
          const previous = pages.get(key);
          if (previous) previous.page.location = location;
        }
      }
    }
    visit(tree, []);
  }

  function find(query: string) {
    const hits = [];
    const seen = new Set<string>();
    for (const match of index.search(query)) {
      const section = sections.get(match.id);
      if (!section || seen.has(section.key)) continue;
      seen.add(section.key);
      hits.push(result(section, query, match.terms));
      if (hits.length === limit) return hits;
    }

    // A word prefix won't find "connect" inside "bridgeConnector".
    const needle = query.toLowerCase();
    for (const section of sections.values()) {
      if (seen.has(section.key)) continue;
      const fields = [section.title, section.heading, section.body];
      if (!fields.some(field => field.toLowerCase().includes(needle))) continue;
      seen.add(section.key);
      hits.push(result(section, query, []));
      if (hits.length === limit) break;
    }
    return hits;
  }

  return { refresh, find };
}
