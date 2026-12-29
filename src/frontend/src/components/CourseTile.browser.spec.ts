import { mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { h } from 'vue';
import '../fonts.css';
import '../styles.css';
import '../forced-colours.css';
import { useLocale, type Lang } from '../locale.js';
import type { Theme } from '../shell/theme.js';
import { capitalsCentre, centre, loadLabelFont } from '../testing/alignment.js';
import { textContrast } from '../testing/contrast.js';
import CourseTile from './CourseTile.vue';
import { COURSE_STATE_KINDS, isUnremarkable, type CourseState } from './course-state.js';

const WIDTHS = [1280, 390];
const HEIGHT = 900;
const CONTEXTS = ['grid', 'board', 'tray'] as const;
const LANGS: readonly Lang[] = ['vi', 'en'];
const THEMES: readonly Theme[] = ['light', 'dark'];
const TEXT_CONTRAST_MIN = 4.5;
const OFF_AXIS_MAX_PX = 0.5;
const NARROWEST_COLUMN_PX = 212;
const STATES: CourseState[] = COURSE_STATE_KINDS.map((kind) => ({ kind, grade: 6.6, courseCode: 'CS469', term: { year: 2026, number: 3 }, termNumbers: [2], credits: 140 }));
const NAMES = ['Vi tích phân II', 'Lý thuyết game, hệ thống đa tác nhân và thuật toán xã hội'];

let host: HTMLDivElement;

beforeEach(async () => {
  setActivePinia(createPinia());
  host = document.createElement('div');
  document.body.append(host);
  await loadLabelFont();
});
afterEach(() => {
  host.remove();
  delete document.documentElement.dataset.theme;
});

const control = () => h('button', { type: 'button', class: 'tile-control', 'aria-label': 'zz-control' });

function show(props: Record<string, unknown>, controls = 0): HTMLElement {
  const slot = document.createElement('div');
  slot.style.width = `${NARROWEST_COLUMN_PX}px`;
  host.append(slot);
  const options = { attachTo: slot, props: { code: 'CS252', name: NAMES[0], credits: 4, group: 'elec', ...props }, ...(controls && { slots: { trailing: () => Array.from({ length: controls }, control) } }) };
  return mount(CourseTile, options as never).element as HTMLElement;
}

const box = (el: Element) => el.getBoundingClientRect();
const CONTROLS_IN = { grid: 0, board: 3, tray: 1 } as const;

describe.each(WIDTHS)('a course tile at %i px', (width) => {
  beforeEach(() => page.viewport(width, HEIGHT));

  it.each(CONTEXTS)('has one height in every state, with a short or a long name (%s)', (context) => {
    for (const lang of LANGS) {
      useLocale().set(lang);
      const heights = STATES.flatMap((state) => NAMES.map((name) => box(show({ state, name, context, vacant: state.kind === 'slot' }, CONTROLS_IN[context])).height));
      expect(new Set(heights).size, lang).toBe(1);
    }
  });

  it('keeps the credits, the grade and the controls inside the tile, none over another', () => {
    for (const state of STATES) {
      const tile = show({ state, context: 'board' }, CONTROLS_IN.board);
      expect(box(tile.querySelector('.course-word')!).right).toBeLessThanOrEqual(box(tile.querySelector('.course-controls')!).left);
      expect(box(tile.querySelector('.course-controls')!).right).toBeLessThanOrEqual(box(tile).right);
      expect(tile.scrollWidth).toBe(tile.clientWidth);
    }
  });

  it('shows no word for a state that asks for nothing, and still says it to a screen reader', () => {
    for (const state of STATES.filter(({ kind }) => isUnremarkable(kind))) {
      const tile = show({ state, name: NAMES[1] });
      const word = tile.querySelector<HTMLElement>('.course-word')!;
      expect(word.textContent).not.toBe('');
      expect(box(tile.querySelector('.course-say')!).width).toBeLessThanOrEqual(1);
      const name = tile.querySelector<HTMLElement>('.course-name')!;
      expect(name.scrollHeight).toBeLessThanOrEqual(name.clientHeight);
      expect(box(name).bottom).toBeLessThanOrEqual(box(tile).bottom);
    }
  });

  it('fits every state word in the grid, uncut', () => {
    for (const lang of LANGS) {
      useLocale().set(lang);
      for (const state of STATES.filter(({ kind }) => !isUnremarkable(kind))) {
        const tile = show({ state });
        const gradeSaysIt = tile.matches('.is-done') ? tile.querySelector<HTMLElement>('.course-grade') : null;
        const word = gradeSaysIt ?? tile.querySelector<HTMLElement>('.course-word')!;
        expect(word.scrollWidth, word.textContent!).toBeLessThanOrEqual(word.clientWidth);
      }
    }
  });
});

it('draws a taken course at the height of a small control in every state', () => {
  expect(new Set(STATES.map((state) => box(show({ state, density: 'mini' })).height))).toEqual(new Set([32]));
});

it('is as tall as the place it is dropped on', () => {
  const place = document.createElement('div');
  place.className = 'course-drop';
  host.append(place);
  expect(box(place).height).toBe(box(show({ state: STATES[0], context: 'board' })).height);
});

it('sits the state word on the middle of its icon', () => {
  const tile = show({ state: { kind: 'passed' } });
  expect(Math.abs(centre(tile.querySelector('.course-line .icon')!) - capitalsCentre(tile.querySelector<HTMLElement>('.course-word')!))).toBeLessThanOrEqual(OFF_AXIS_MAX_PX);
});

it.each(THEMES)('keeps every state word and grade at 4.5:1 (%s)', (theme) => {
  document.documentElement.dataset.theme = theme;
  for (const state of STATES) {
    const tile = show({ state });
    for (const text of tile.querySelectorAll('.course-word, .course-grade')) expect(textContrast(text), `${state.kind} ${text.className}`).toBeGreaterThanOrEqual(TEXT_CONTRAST_MIN);
  }
});

it('moves nothing when the pointer is over it and shows the controls', async () => {
  await page.viewport(WIDTHS[0]!, HEIGHT);
  const tile = show({ state: { kind: 'retake', grade: 3.5 }, context: 'board' }, CONTROLS_IN.board);
  const boxes = () => [tile, ...tile.querySelectorAll('*')].map((el) => JSON.stringify(box(el)));
  const atRest = boxes();
  await userEvent.hover(tile);
  await expect.poll(() => getComputedStyle(tile.querySelector('.course-controls')!).opacity).toBe('1');
  expect(boxes()).toEqual(atRest);
});
