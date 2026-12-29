import { mount } from '@vue/test-utils';
import { afterEach, describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import type { Router } from 'vue-router';
import App from '../App.vue';
import { calendar } from '../calendar/testing/fixtures.js';
import '../fonts.css';
import '../styles.css';
import { mockApi, status } from '../testing/fetch.js';
import { setup } from '../testing/signed-in.js';
import { accessPrograms, adminPrograms, course, curriculum, EVERY_GRANT, group, GROUP_BASE_ID, GROUP_ELECTIVE_ID, PROGRAM_ID } from './testing/fixtures.js';

const WIDE = [1280, 900] as const;
const RULE = { earliest: { yearOfStudy: 4, number: 2 as const }, creditMinimum: null, isInternship: false, directlyAfter: null };
const BARE = course('ZZ101');
const FILLED = course('ZZ102', { prerequisites: [], offeringTerms: [1, 3] });
const RULED = course('ZZ103', { prerequisites: ['ZZ101'], offeringTerms: [1], registrationRule: RULE });
const LONG_NAME = 'Học phần thử có một cái tên rất dài để không vừa một dòng của bảng';
const LONG = course('ZZ104', { nameVi: LONG_NAME });
const LONG_CODE = course('ZZZ00101');
const SAVED = curriculum([group(GROUP_BASE_ID, 'Nhóm thử một', { courses: [BARE, FILLED, RULED, LONG, LONG_CODE] }), group(GROUP_ELECTIVE_ID, 'Nhóm thử hai', { courses: [FILLED] })]);
const SETTLED_MS = 700;

let unmount = (): void => {};
afterEach(() => unmount());

async function open(path: string, ready: string): Promise<Router> {
  await page.viewport(...WIDE);
  mockApi({
    'GET /admin/grants': EVERY_GRANT,
    'GET /notifications/unread-count': { unread: 0 },
    'GET /admin/programs': { programs: [adminPrograms().programs[1]] },
    'GET /admin/access/programs': accessPrograms(),
    'GET /programs/ZZPROG/curricula/2024': SAVED,
    'GET /programs/ZZPROG/curricula/2025': SAVED,
    'GET /academic-calendar': calendar(),
    [`POST /admin/programs/${PROGRAM_ID}/calendar-events`]: status(400, { statusCode: 400, code: 'validation_failed', message: ['title should not be empty'], fieldErrors: [{ field: 'title', rule: 'isNotEmpty', each: false, values: {}, message: 'title should not be empty' }] }),
  });
  const { pinia, router } = await setup(path);
  const app = mount(App, { attachTo: document.body, global: { plugins: [pinia, router] } });
  unmount = () => app.unmount();
  await shown(ready);
  await document.fonts.ready;
  return router;
}

const at = (test: string) => `[data-test="${test}"]`;
const all = (selector: string) => [...document.querySelectorAll<HTMLElement>(selector)];
const shown = (selector: string) => expect.poll(() => document.querySelector(selector)).not.toBeNull();
const settled = () => new Promise((resolve) => setTimeout(resolve, SETTLED_MS));
const boxOf = (element: Element) => {
  const { left, top, width, height } = element.getBoundingClientRect();
  return [left, top, width, height].map(Math.round);
};
const boxes = (selector: string) => all(selector).map(boxOf);
const columns = () => all('.admin-courses thead th').map((cell) => boxOf(cell)[0]);

describe('a part of an admin screen has one size in all its states', () => {
  it('keeps every course row as high as the others, whatever is recorded', async () => {
    await open('/admin/curriculum', at('course-row'));
    expect(new Set(boxes(at('course-row')).map(([, , , height]) => height)).size).toBe(1);
  });

  it('sets the credits under their heading, on the right', async () => {
    await open('/admin/curriculum', at('course-row'));
    const right = document.querySelector('.admin-courses thead .credits')!.getBoundingClientRect().right;
    for (const cell of all('.admin-courses tbody .num')) {
      expect(getComputedStyle(cell).textAlign).toBe('right');
      expect(cell.getBoundingClientRect().right).toBeCloseTo(right, 0);
    }
    expect(all('.admin-courses tbody .num').length).toBe(all(at('course-row')).length);
  });

  it('cuts a long course name to one line and keeps it whole for the tooltip', async () => {
    await open('/admin/curriculum', at('course-row'));
    const name = document.querySelector<HTMLElement>('[data-course="ZZ104"] .name [title]')!;
    expect(name.scrollWidth).toBeGreaterThan(name.clientWidth);
    expect(name.title).toBe(LONG_NAME);
  });

  it('keeps a long course code on one line', async () => {
    await open('/admin/curriculum', at('course-row'));
    const [short, long] = ['ZZ101', 'ZZZ00101'].map((code) => document.querySelector(`[data-course="${code}"] ${at('course-open')}`)!);
    expect(boxOf(long!)[3]).toBe(boxOf(short!)[3]);
  });

  it('starts the facts of a group under its name', async () => {
    await open('/admin/curriculum', at('course-row'));
    const row = document.querySelector(at('group-row'))!;
    const words = document.createRange();
    words.selectNodeContents(row.querySelector('.group-name')!.lastChild!);
    const fact = document.createRange();
    fact.selectNodeContents(row.querySelector(at('group-credits'))!);
    expect(fact.getBoundingClientRect().left).toBeCloseTo(words.getBoundingClientRect().left, 0);
  });

  it('keeps what is recorded inside its column', async () => {
    await open('/admin/curriculum', at('course-row'));
    for (const value of all('.rule-value > *')) expect(value.getBoundingClientRect().right, value.textContent ?? '').toBeLessThanOrEqual(value.closest('td')!.getBoundingClientRect().right);
  });

  it('keeps the columns of the course table in place from one group to the next', async () => {
    await open('/admin/curriculum', at('course-row'));
    const before = columns();
    await userEvent.click(all(at('group-open'))[1]!);
    await expect.poll(() => all(at('course-row')).length).toBe(1);
    expect(columns()).toEqual(before);
  });

  it('does not move the table when a course is selected', async () => {
    await open('/admin/curriculum', at('course-row'));
    const before = boxes(at('course-row'));
    await userEvent.click(document.querySelector(at('pick-course'))!);
    await shown(at('bulk-terms'));
    expect(boxes(at('course-row'))).toEqual(before);
  });

  it('leaves the save button where it is when the server refuses the form', async () => {
    await open('/admin/calendar', at('event-row'));
    await userEvent.click(document.querySelector(at('add-event'))!);
    await shown(`dialog[open] ${at('dialog-save')}`);
    await expect.poll(() => document.querySelector('dialog[open]')!.getAnimations().length).toBe(0);
    expect(document.querySelector('dialog[open]')!.getBoundingClientRect().right).toBeLessThanOrEqual(window.innerWidth);
    const before = boxes(at('dialog-save'));
    const fields = boxes('dialog[open] .input');
    await userEvent.click(document.querySelector(at('dialog-save'))!);
    await shown(at('field-error'));
    await expect.poll(() => boxes(at('dialog-save'))).toEqual(before);
    expect(boxes('dialog[open] .input')).toEqual(fields);
  });

  it('keeps the program at one place on every tab that has one', async () => {
    const router = await open('/admin/curriculum', at('course-row'));
    const program = () => boxes('.scope-bar .program .label')[0];
    const before = program();
    await router.push('/admin/calendar');
    await shown(at('event-row'));
    await settled();
    expect(program()).toEqual(before);
  });
});

describe('a school date on a phone', () => {
  it('keeps its actions beside its title', async () => {
    await open('/admin/calendar', at('event-row'));
    await page.viewport(380, 780);
    for (const row of all(at('event-row'))) {
      const title = row.querySelector('.event-title')!.getBoundingClientRect();
      const acts = row.querySelector('.row-acts')!.getBoundingClientRect();
      expect(acts.left).toBeGreaterThanOrEqual(title.right);
      expect(acts.top).toBeLessThan(title.bottom);
    }
  });
});

describe('the overview on a phone', () => {
  it('shows what each cohort lacks whole, inside its card', async () => {
    await open('/admin/overview', at('overview-cohort'));
    await page.viewport(360, 780);
    const card = document.querySelector(at('overview-program'))!.getBoundingClientRect();
    for (const chip of all(`${at('overview-program')} .chip`)) expect(chip.getBoundingClientRect().right).toBeLessThanOrEqual(card.right);
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(360);
  });
});

describe('hovering an admin screen', () => {
  it.each([
    ['/admin/overview', at('overview-cohort'), '.admin-page :is(a, button, tr.clickable)'],
    ['/admin/curriculum', at('course-row'), '.admin-page :is(a, button, tr.clickable)'],
    ['/admin/calendar', at('event-row'), '.admin-page :is(a, button, tr.clickable)'],
  ])('moves nothing on %s', async (path, ready, selector) => {
    await open(path, ready);
    await settled();
    const before = boxes(selector);
    for (const element of all(selector)) {
      if (element.matches(':disabled')) continue;
      await userEvent.hover(element, { force: true });
      expect(boxes(selector)).toEqual(before);
    }
  });
});
