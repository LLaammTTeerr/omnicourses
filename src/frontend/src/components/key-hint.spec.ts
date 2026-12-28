import { afterEach, describe, expect, it, vi } from 'vitest';
import { chordHint } from './key-hint.js';

describe('chordHint', () => {
  afterEach(() => vi.restoreAllMocks());

  it.each([
    ['MacIntel', '⌘Z'],
    ['iPad', '⌘Z'],
    ['iPhone', '⌘Z'],
    ['Win32', 'Ctrl+Z'],
    ['Linux x86_64', 'Ctrl+Z'],
    ['Linux armv8l', 'Ctrl+Z'],
  ])('names the key a %s keyboard has', (platform, hint) => {
    vi.spyOn(navigator, 'platform', 'get').mockReturnValue(platform);
    expect(chordHint('Z')).toBe(hint);
  });
});
