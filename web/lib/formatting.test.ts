import { expect, test } from 'vitest';
import { codeDelimiter, formatLines, insertBlock, markdownLink } from './formatting';

test('normal text removes a Sheaf heading marker', () => {
  const result = formatLines('$$ Setup', { start: 4, end: 4 }, '');
  expect(result.text).toBe('Setup');
});

test('numbering replaces existing bullets', () => {
  const text = '- One\n- Two';
  const result = formatLines(text, { start: 0, end: text.length }, 'numbered');
  expect(result.text).toBe('1. One\n2. Two');
});

test('a selected newline leaves the next line alone', () => {
  const result = formatLines('One\nTwo', { start: 0, end: 4 }, '$ ');
  expect(result.text).toBe('$ One');
  expect(result.end).toBe(3);
});

test('a divider gets a blank line on each side', () => {
  const text = insertBlock('One\nTwo', { start: 3, end: 3 }, '---');
  expect(text).toBe('\n\n---\n');
});

test('a code fence is longer than the backticks in the example', () => {
  expect(codeDelimiter('```js', 3)).toBe('````');
});

test('links preserve spaces in the destination', () => {
  expect(markdownLink('Guide', '/docs/my notes')).toBe('[Guide](</docs/my%20notes>)');
});
