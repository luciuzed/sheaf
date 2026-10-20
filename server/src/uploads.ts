import type { FastifyRequest } from 'fastify';
import { z } from 'zod';
import { RequestError } from './errors.js';
import type { Problem } from './attachments.js';
import { readMarkdown } from './markdown/front-matter.js';
import { firstHeading } from './markdown/renderer.js';
import { isFolderPath, maxMarkdown } from './storage/index.js';
import { isUploadName, slugTitle } from './storage/names.js';

const submission = z.object({
  directory: z.array(z.string()).refine(isFolderPath).default([]),
  imageDecisions: z.record(z.string(), z.enum(['rename', 'replace'])).default({}),
  checkOnly: z.boolean().default(false),
  pages: z.array(z.object({
    key: z.string().refine(isUploadName),
    title: z.string().trim().min(1).max(200).optional(),
    decision: z.enum(['keep', 'replace']).optional(),
    markdown: z.string().optional(),
  })).min(1).max(20),
});

function uploadedPage(key: string, source: string, title?: string) {
  const parsed = readMarkdown(source);
  let body = parsed.body;
  const heading = parsed.title ? undefined : firstHeading(body);
  if (heading) {
    const lines = body.split('\n');
    lines.splice(heading.start, heading.end - heading.start);
    body = lines.join('\n');
  }

  const name = title ?? parsed.title ?? heading?.text ?? slugTitle(key.slice(0, -3));
  const offset = source.split(/\r\n?|\n/).length - parsed.body.split('\n').length;
  return { title: name, markdown: body, offset, removedHeading: heading?.start };
}

async function readFiles(request: FastifyRequest) {
  let body = request.body;
  const files = new Map<string, Buffer>();
  if (!request.isMultipart()) return { body, files };

  let totalSize = 0;
  for await (const part of request.parts()) {
    if (part.type === 'file') {
      const name = part.filename;
      if (part.fieldname !== 'file' || !isUploadName(name) || files.has(name)) {
        throw new RequestError(400, 'Invalid or duplicate filename.');
      }
      const bytes = await part.toBuffer();
      totalSize += bytes.length;
      if (totalSize > 80 * 1024 * 1024) throw new RequestError(413, 'Upload batches are limited to 80 MB.');
      files.set(name, bytes);
      continue;
    }

    if (part.fieldname !== 'submission' || body !== undefined || part.valueTruncated) {
      throw new RequestError(400, 'Invalid upload metadata.');
    }
    try {
      body = JSON.parse(String(part.value));
    } catch {
      throw new RequestError(400, 'Invalid upload metadata.');
    }
  }
  return { body, files };
}

export async function readSubmission(request: FastifyRequest, editing = false) {
  const { body, files } = await readFiles(request);
  const input = submission.safeParse(body);
  if (!input.success) throw new RequestError(400, 'Choose a folder and submit 1 to 20 pages with valid titles.');

  const { directory, checkOnly, pages, imageDecisions } = input.data;
  if (!editing && !directory.length) throw new RequestError(400, 'Choose a folder.');
  if (editing && pages.length !== 1) throw new RequestError(400, 'Edit one page at a time.');
  const keys = new Set(pages.map(page => page.key));
  if (keys.size !== pages.length) throw new RequestError(400, 'Each page needs a unique filename.');

  const errors: Problem[] = [];
  const drafts = [];
  const attachments = new Map<string, Buffer>();
  for (const [file, bytes] of files) {
    if (!keys.has(file)) attachments.set(file, bytes);
  }

  for (const page of pages) {
    const { key, title, markdown } = page;
    if (markdown !== undefined) {
      if (files.has(key)) throw new RequestError(400, 'Provide one source per page.');
      const name = title ?? slugTitle(key.replace(/\.md$/i, ''));
      drafts.push({ ...page, markdown: markdown.replace(/\r\n?/g, '\n'), title: name });
      continue;
    }

    const bytes = files.get(key);
    if (!bytes || !key.toLowerCase().endsWith('.md')) {
      errors.push({ file: key, message: 'Select a Markdown (.md) file.' });
      continue;
    }
    if (bytes.length > maxMarkdown) {
      errors.push({ file: key, message: 'Markdown files are limited to 2 MB.' });
      continue;
    }

    let source;
    try {
      source = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    } catch {
      errors.push({ file: key, message: 'Markdown files must be UTF-8 text.' });
      continue;
    }
    drafts.push({ ...page, ...uploadedPage(key, source, title) });
  }

  return { directory, checkOnly, drafts, errors, attachments, imageDecisions };
}
