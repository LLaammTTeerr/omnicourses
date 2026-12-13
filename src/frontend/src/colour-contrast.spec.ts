// @vitest-environment node
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { GROUP_IDS, groupClass } from './groups.js';
import type { Theme } from './shell/theme.js';
import { cascade, resolveColour, sfcStyle, type Declarations } from './testing/css-colour.js';
import { contrastRatio } from './testing/wcag.js';

const THEMES: readonly Theme[] = ['light', 'dark'];
const TEXT_CONTRAST_MIN = 4.5;
const NON_TEXT_CONTRAST_MIN = 3;
const OKLAB_MID_GREY = 99;
const CHANNEL_TOLERANCE_DIGITS = 0;

const read = (path: string): string => readFileSync(new URL(path, import.meta.url), 'utf8');
const styles = read('./styles.css');
const calendar = sfcStyle(read('./calendar/CalendarView.vue'));
const dashboard = sfcStyle(read('./dashboard/DashboardView.vue'));

const THEME_RULES: Record<Theme, readonly string[]> = {
  light: [':root'],
  dark: [':root', ":root[data-theme='dark']"],
};

const GROUP_RULES: Record<Theme, (group: string) => readonly string[]> = {
  light: (group) => [`.${group}`, "[class*='g-']", `:root:not([data-theme='dark']) .${group}`],
  dark: (group) => [`.${group}`, `:root[data-theme='dark'] .${group}`, "[class*='g-']", ":root[data-theme='dark'] [class*='g-']"],
};

const GROUP_INK = 'var(--c-ink)';

const GROUP_BACKGROUNDS: readonly [string, string][] = [
  ['surface', 'var(--surface)'],
  ['tint (c-air)', 'var(--c-air)'],
  ['chip (c-soft)', cascade(styles, ['.chip.soft']).background!],
  ['calendar badge', cascade(calendar, ['.cal-ev .code em']).background!],
];

const STATUS_TEXT_RULES: readonly [string, string][] = [
  ...['ok', 'warn', 'bad', 'info'].map((tone): [string, string] => [styles, `.chip.${tone}`]),
  [dashboard, '.db-attn .bad .tl'],
];

const STATUS_ICON_RULES: readonly [string, string][] = ['warn', 'info'].map((tone) => [dashboard, `.db-attn .${tone} .tl`]);

const contrast = (text: string, background: string, vars: Declarations): number => contrastRatio(resolveColour(text, vars), resolveColour(background, vars));

function ruleContrast(sheet: string, selector: string, theme: Theme): number {
  const rule = cascade(sheet, [selector]);
  return contrast(rule.color!, rule.background!, cascade(styles, THEME_RULES[theme]));
}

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

  it.each(THEMES)('keeps every status chip and the dashboard attention count at 4.5:1 (%s)', (theme) => {
    for (const [sheet, selector] of STATUS_TEXT_RULES) expect(ruleContrast(sheet, selector, theme), selector).toBeGreaterThanOrEqual(TEXT_CONTRAST_MIN);
  });

  it.each(THEMES)('keeps the dashboard attention icons at 3:1 (%s)', (theme) => {
    for (const [sheet, selector] of STATUS_ICON_RULES) expect(ruleContrast(sheet, selector, theme), selector).toBeGreaterThanOrEqual(NON_TEXT_CONTRAST_MIN);
  });
});
