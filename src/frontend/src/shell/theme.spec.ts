import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { nextTick } from 'vue';
import indexHtml from '../../index.html?raw';
import { THEME_STORAGE_KEY, useTheme } from './theme.js';

function systemPrefersDark(dark: boolean) {
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: dark && query.includes('dark') }));
}

describe('theme store', () => {
  beforeEach(() => {
    delete document.documentElement.dataset.theme;
    setActivePinia(createPinia());
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('follows the system until the student chooses', async () => {
    systemPrefersDark(true);
    expect(useTheme().theme).toBe('dark');
    await nextTick();
    expect(document.documentElement.dataset.theme).toBe('dark');
  });

  it('starts light on a light system', () => {
    systemPrefersDark(false);
    expect(useTheme().theme).toBe('light');
  });

  it('toggles, sets <html data-theme> and remembers the choice after a reload', async () => {
    systemPrefersDark(false);
    useTheme().toggle();
    await nextTick();
    expect(document.documentElement.dataset.theme).toBe('dark');
    setActivePinia(createPinia());
    expect(useTheme().theme).toBe('dark');
  });

  it('ignores a stored value that is not a theme', () => {
    systemPrefersDark(false);
    localStorage.setItem(THEME_STORAGE_KEY, 'sepia');
    expect(useTheme().theme).toBe('light');
  });

  it('still switches when the browser blocks storage', () => {
    systemPrefersDark(false);
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    const theme = useTheme();
    theme.set('dark');
    expect(theme.theme).toBe('dark');
  });

  it('goes back to following the system, also when the system changes', async () => {
    let change!: (event: { matches: boolean }) => void;
    vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: (_type: string, listener: typeof change) => (change = listener) }));
    const theme = useTheme();
    theme.set('light');
    change({ matches: true });
    expect(theme.theme).toBe('light');
    theme.set('system');
    await nextTick();
    expect(document.documentElement.dataset.theme).toBe('dark');
    setActivePinia(createPinia());
    expect(useTheme().choice).toBe('system');
  });

  it('fades from one theme to the other where the browser can', async () => {
    systemPrefersDark(false);
    const finished = Promise.resolve();
    const start = vi.fn((update: () => void) => (update(), { ready: finished, finished }));
    vi.stubGlobal('document', Object.assign(document, { startViewTransition: start }));
    useTheme().set('dark');
    await nextTick();
    expect(start).toHaveBeenCalledOnce();
    expect(document.documentElement.dataset.theme).toBe('dark');
    delete (document as Partial<Document>).startViewTransition;
  });

  it('shares its storage key with the script that paints index.html', () => {
    expect(indexHtml).toContain(`'${THEME_STORAGE_KEY}'`);
  });
});
