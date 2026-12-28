import { describe, expect, it } from 'vitest';
import type { RouteRecordRaw } from 'vue-router';
import { routes } from '../router.js';
import { HELP_PAGES, helpFor } from './content.js';

const FEWEST_STEPS = 2;
const MOST_STEPS = 5;

const namesOf = (records: readonly RouteRecordRaw[], parents: readonly unknown[] = []): unknown[][] =>
  records.flatMap((record) => {
    const path = [...parents, record.name];
    return record.children ? namesOf(record.children, path) : record.name ? [path] : [];
  });

const appRoutes = namesOf(routes.filter((route) => route.meta?.layout === 'app'));

describe('help for every page of the app', () => {
  it.each(appRoutes.map((names) => [String(names.at(-1)), names] as const))('has its own words for %s', (_name, names) => {
    expect(helpFor(names)).not.toBe(HELP_PAGES.app);
  });

  it('explains the app where a page has no help of its own', () => {
    expect(helpFor(['privacy'])).toBe(HELP_PAGES.app);
  });

  it.each(Object.entries(HELP_PAGES))('stays short and is written in both languages: %s', (_name, page) => {
    expect(page.steps.length).toBeGreaterThanOrEqual(FEWEST_STEPS);
    expect(page.steps.length).toBeLessThanOrEqual(MOST_STEPS);
    for (const words of [page.name, page.purpose, ...page.steps.map((step) => step.text), ...(page.keys?.() ?? []).map((keys) => keys.does)]) {
      expect(words.vi).not.toBe('');
      expect(words.en).not.toBe('');
    }
  });

  it('lists the keys that move a course in the planner', () => {
    const chords = helpFor(['plans', 'plan']).keys!().flatMap((keys) => keys.chords);
    expect(chords).toEqual(expect.arrayContaining(['Space', '←', '→', 'Enter', 'Esc', 'Delete']));
  });
});
