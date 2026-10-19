'use client';

import { Copy } from 'lucide-react';
import { useState } from 'react';
import { copyText } from '../lib/clipboard';

export function GuideCopy({ text }: { text: string }) {
  const [label, setLabel] = useState('Copy Markdown');

  async function copyGuide() {
    const copied = await copyText(text);
    setLabel(copied ? 'Copied' : 'Copy failed');
    window.setTimeout(() => setLabel('Copy Markdown'), 1500);
  }

  return (
    <button className="button" type="button" onClick={copyGuide}>
      <Copy size={16} aria-hidden />
      <span aria-live="polite">{label}</span>
    </button>
  );
}
