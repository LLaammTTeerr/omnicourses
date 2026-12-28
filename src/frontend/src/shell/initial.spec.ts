import { afterEach, expect, it, vi } from 'vitest';

afterEach(() => vi.unstubAllGlobals());

it('still gives a letter in a browser without Intl.Segmenter, where the whole app would otherwise not start', async () => {
  vi.stubGlobal('Intl', { Segmenter: undefined });
  vi.resetModules();
  const { firstCharacter } = await import('./initial.js');
  expect(firstCharacter('🎓 Lan')).toBe('🎓');
  expect(firstCharacter('')).toBe('');
});
