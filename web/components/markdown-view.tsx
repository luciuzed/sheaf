'use client';

import type { MouseEvent } from 'react';
import { copyText } from '../lib/clipboard';

async function copyCode(event: MouseEvent<HTMLDivElement>) {
  const button = event.target;
  if (!(button instanceof HTMLButtonElement) || !button.hasAttribute('data-copy-code')) return;

  const block = button.closest('.code-block');
  const code = block?.querySelector('pre code');
  if (!code) return;

  const copied = await copyText(code.textContent ?? '');
  button.textContent = copied ? 'Copied' : 'Copy failed';
  window.setTimeout(() => {
    button.textContent = 'Copy';
  }, 1500);
}

export function MarkdownView({ html }: { html: string }) {
  return <div className="markdown" onClick={copyCode} dangerouslySetInnerHTML={{ __html: html }} />;
}
