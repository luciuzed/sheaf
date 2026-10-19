import { expect, test } from 'vitest';
import { appearanceFrom } from './appearance';

test('a missing color defaults to Mint', () => {
  const settings = appearanceFrom({ theme: 'light' });

  expect(settings.theme).toBe('light');
  expect(settings.accent).toBe('Mint');
});

test('monochrome keeps the last accent color', () => {
  const settings = appearanceFrom({ palette: 'mono', accent: 'Violet' });

  expect(settings.palette).toBe('mono');
  expect(settings.accent).toBe('Violet');
});

test('an unknown color falls back to Mint', () => {
  const settings = appearanceFrom({ accent: 'unknown' });
  expect(settings.accent).toBe('Mint');
});
