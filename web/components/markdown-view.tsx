'use client';

import type { MouseEvent } from 'react';

function copySelection(text: string) {
  const previous = document.activeElement;
  const field = document.createElement('textarea');
  field.value = text;
  field.readOnly = true;
  field.style.cssText = 'position: fixed; top: 0; left: 0; opacity: 0; pointer-events: none';
  document.body.append(field);

  try {
    field.select();
    field.setSelectionRange(0, text.length);
    return document.execCommand('copy');
  } catch {
    return false;
  } finally {
    field.remove();
    if (previous instanceof HTMLElement) previous.focus({ preventScroll: true });
  }
}

async function copyText(text: string) {
  // A local server over HTTP may not have access to the Clipboard API.
  if (!navigator.clipboard?.writeText) return copySelection(text);

  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return copySelection(text);
  }
}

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
