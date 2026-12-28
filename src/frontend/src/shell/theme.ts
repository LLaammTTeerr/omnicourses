import { defineStore } from 'pinia';
import { computed, ref, watch } from 'vue';
import { readStored, writeStored } from '../browser-storage.js';

export type Theme = 'light' | 'dark';
export type ThemeChoice = Theme | 'system';

export const THEME_STORAGE_KEY = 'omnicourse.theme';

const THEME_CHANGE_ATTRIBUTE = 'themeChange';

function savedChoice(): ThemeChoice {
  const saved = readStored(THEME_STORAGE_KEY);
  return saved === 'light' || saved === 'dark' ? saved : 'system';
}

const systemDark = (): MediaQueryList | null => (typeof matchMedia === 'function' ? matchMedia('(prefers-color-scheme: dark)') : null);

function paint(theme: Theme): void {
  const root = document.documentElement;
  root.dataset.theme = theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', getComputedStyle(root).getPropertyValue('--surface').trim());
}

function fadeTo(theme: Theme): void {
  if (typeof document.startViewTransition !== 'function' || document.hidden) {
    paint(theme);
    return;
  }
  const root = document.documentElement;
  root.dataset[THEME_CHANGE_ATTRIBUTE] = theme;
  const change = document.startViewTransition(() => paint(theme));
  change.ready.catch(() => undefined);
  void change.finished
    .catch(() => undefined)
    .then(() => {
      if (root.dataset[THEME_CHANGE_ATTRIBUTE] === theme) delete root.dataset[THEME_CHANGE_ATTRIBUTE];
    });
}

export const useTheme = defineStore('theme', () => {
  const system = systemDark();
  const systemTheme = ref<Theme>(system?.matches ? 'dark' : 'light');
  system?.addEventListener?.('change', ({ matches }) => (systemTheme.value = matches ? 'dark' : 'light'));

  const choice = ref<ThemeChoice>(savedChoice());
  const theme = computed<Theme>(() => (choice.value === 'system' ? systemTheme.value : choice.value));

  function set(next: ThemeChoice): void {
    choice.value = next;
    writeStored(THEME_STORAGE_KEY, next);
  }

  function toggle(): void {
    set(theme.value === 'dark' ? 'light' : 'dark');
  }

  paint(theme.value);
  watch(theme, fadeTo);

  return { choice, theme, set, toggle };
});
