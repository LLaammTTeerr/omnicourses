// @vitest-environment node
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { GROUP_IDS, groupClass } from './groups.js';
import type { Theme } from './shell/theme.js';
import { cascade, resolveColour, type Declarations } from './testing/css-colour.js';
import { contrastRatio } from './testing/wcag.js';

const THEMES: readonly Theme[] = ['light', 'dark'];
const TEXT_CONTRAST_MIN = 4.5;
const OKLAB_MID_GREY = 99;
const CHANNEL_TOLERANCE_DIGITS = 0;

const read = (path: string): string => readFileSync(new URL(path, import.meta.url), 'utf8');
const styles = read('./styles.css');

const THEME_RULES: Record<Theme, readonly string[]> = {
  light: [':root'],
  dark: [':root', ":root[data-theme='dark']"],
};

const GROUP_RULES: Record<Theme, (group: string) => readonly string[]> = {
  light: (group) => ["[class*='g-']", `.${group}`],
  dark: (group) => [`.${group}`, `:root[data-theme='dark'] .${group}`, "[class*='g-']", ":root[data-theme='dark'] [class*='g-']"],
};

const GROUP_INK = 'var(--c-ink)';

const GROUP_BACKGROUNDS: readonly [string, string][] = [
  ['surface', 'var(--surface)'],
  ['tint (c-air)', 'var(--c-air)'],
  ['chip (c-soft)', cascade(styles, ['.chip.soft']).background!],
];

const TABLE_ROW = 'var(--surface-2)';
const HOVERED_TABLE_ROW = `color-mix(in oklab, var(--info) 7%, ${TABLE_ROW})`;

const STATUS_CHIPS: readonly string[] = ['ok', 'warn', 'bad', 'info'].map((tone) => `.chip.${tone}`);

const contrast = (text: string, background: string, vars: Declarations): number => contrastRatio(resolveColour(text, vars), resolveColour(background, vars));

function ruleContrast(selector: string, theme: Theme): number {
  const rule = cascade(styles, [selector]);
  return contrast(rule.color!, rule.background!, cascade(styles, THEME_RULES[theme]));
}

const DIVIDER_CONTRAST_MIN = 1.2;

const BACKDROP_CONTRAST_MAX = 1.4;

const HUE_APART_MIN_DEGREES = 20;
const GREY_CHROMA_MAX = 40;
const STATUS_TOKENS = ['--ok', '--warn', '--bad'];

function hueOf(token: string, vars: Declarations): number | null {
  const [r, g, b] = resolveColour(`var(${token})`, vars);
  const max = Math.max(r, g, b);
  const chroma = max - Math.min(r, g, b);
  if (chroma < GREY_CHROMA_MAX) return null;
  const sixth = max === r ? (g - b) / chroma : max === g ? 2 + (b - r) / chroma : 4 + (r - g) / chroma;
  return (sixth * 60 + 360) % 360;
}

const degreesApart = (a: number, b: number): number => Math.min(Math.abs(a - b), 360 - Math.abs(a - b));

describe('dividers', () => {
  it.each(THEMES.flatMap((theme) => ['--surface', '--surface-2'].map((on) => [theme, on] as const)))('are seen, not guessed: %s theme on %s', (theme, on) => {
    const vars = cascade(styles, THEME_RULES[theme]);
    expect(contrast('var(--line)', `var(${on})`, vars)).toBeGreaterThanOrEqual(DIVIDER_CONTRAST_MIN);
  });

  it('are one colour, the same as the edge of a card', () => {
    expect(cascade(styles, [':root'])['--edge']).toBe('var(--line)');
  });
});

const READING_INKS = ['--ink', '--ink-2', '--ink-3'] as const;
const READING_GROUNDS = ['--bg', '--surface', '--surface-2', '--surface-3'] as const;

describe('text', () => {
  it.each(THEMES.flatMap((theme) => READING_INKS.flatMap((ink) => READING_GROUNDS.map((on) => [theme, ink, on] as const))))('is read easily: %s theme, %s on %s', (theme, ink, on) => {
    const vars = cascade(styles, THEME_RULES[theme]);
    expect(contrast(`var(${ink})`, `var(${on})`, vars)).toBeGreaterThanOrEqual(TEXT_CONTRAST_MIN);
  });
});

describe('the backdrop', () => {
  it.each(THEMES)('stays fainter than anything a student reads (%s)', (theme) => {
    const vars = cascade(styles, THEME_RULES[theme]);
    const buildingOnARuledLine = `color-mix(in srgb, var(--info) ${vars['--skyline-ink']}, var(--paper-bold))`;
    for (const mark of ['var(--paper-fine)', 'var(--paper-bold)', buildingOnARuledLine]) expect(contrast(mark, 'var(--bg)', vars), mark).toBeLessThanOrEqual(BACKDROP_CONTRAST_MAX);
  });
});

describe('colour contrast (WCAG 1.4.3, 1.4.11)', () => {
  it('mixes colours in oklab as CSS Color 5 defines', () => {
    const [r, g, b] = resolveColour('color-mix(in oklab, #000 50%, #ffffff)');
    for (const channel of [r, g, b]) expect(channel).toBeCloseTo(OKLAB_MID_GREY, CHANNEL_TOLERANCE_DIGITS);
  });

  it.each(THEMES)('keeps every requirement group’s ink at 4.5:1 on what it sits on (%s)', (theme) => {
    for (const group of GROUP_IDS) {
      const vars = cascade(styles, [...THEME_RULES[theme], ...GROUP_RULES[theme](groupClass(group))]);
      for (const [name, background] of GROUP_BACKGROUNDS) expect(contrast(GROUP_INK, background, vars), `${group} on ${name}`).toBeGreaterThanOrEqual(TEXT_CONTRAST_MIN);
    }
  });

  it.each(THEMES)('keeps a course code at 4.5:1 in a table, in progress, not taken and failed, also under the pointer (%s)', (theme) => {
    for (const group of GROUP_IDS) {
      const vars = cascade(styles, [...THEME_RULES[theme], ...GROUP_RULES[theme](groupClass(group))]);
      for (const look of ['.code.c.tinted', '.code.c.hollow', '.code.c.hollow.failed'])
        for (const row of [TABLE_ROW, HOVERED_TABLE_ROW]) expect(contrast(cascade(styles, [look]).color!, row, vars), `${group} ${look} on ${row}`).toBeGreaterThanOrEqual(TEXT_CONTRAST_MIN);
    }
  });

  it.each(THEMES)('keeps every status chip at 4.5:1 (%s)', (theme) => {
    for (const selector of STATUS_CHIPS) expect(ruleContrast(selector, theme), selector).toBeGreaterThanOrEqual(TEXT_CONTRAST_MIN);
  });

  it.each(THEMES)('keeps every requirement group’s hue apart from the status hues (%s)', (theme) => {
    const vars = cascade(styles, THEME_RULES[theme]);
    for (const group of GROUP_IDS) {
      const hue = hueOf(`--${group}`, vars);
      for (const status of STATUS_TOKENS) if (hue !== null) expect(degreesApart(hue, hueOf(status, vars)!), `${group} and ${status}`).toBeGreaterThanOrEqual(HUE_APART_MIN_DEGREES);
    }
  });
});
