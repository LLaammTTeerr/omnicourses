import { mount } from '@vue/test-utils';
import { expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { NO_GRANTS } from '../admin/testing/fixtures.js';
import App from '../App.vue';
import { LANG_STORAGE_KEY } from '../locale.js';
import { NOT_STARTED } from '../onboarding/api.js';
import '../styles.css';
import { mockApi } from '../testing/fetch.js';
import { setup } from '../testing/signed-in.js';
import type { CourseStatus } from './api.js';
import { course, degreeAudit, group, GROUP_A } from './testing/fixtures.js';

const NARROWEST_SUPPORTED_WIDTH = 360;
const PHONE_HEIGHT = 780;
const LAPTOP_WIDTH = 1280;
const LAPTOP_HEIGHT = 800;
const SETTLE_CHECK_MS = 200;

function groupsWiderThanTheScreen(): string[] {
  const screen = document.documentElement.clientWidth;
  return [...document.querySelectorAll<HTMLElement>('[data-test="group"]')]
    .filter((group) => [...group.children].some((part) => part.getBoundingClientRect().right > screen))
    .map((group) => group.querySelector('h3')?.textContent ?? '');
}

it.each(['vi', 'en'] as const)('fits every requirement group on a 360 px phone screen in %s', async (lang) => {
  await page.viewport(NARROWEST_SUPPORTED_WIDTH, PHONE_HEIGHT);
  localStorage.setItem(LANG_STORAGE_KEY, lang);
  mockApi({
    'GET /admin/grants': NO_GRANTS,
    'GET /users/me/audit': degreeAudit(),
    'GET /notifications/unread-count': { unread: 0 },
    'GET /users/me/onboarding': NOT_STARTED,
  });
  const { pinia, router } = await setup('/audit');
  mount(App, { attachTo: document.body, global: { plugins: [pinia, router] } });
  await expect.poll(() => document.querySelectorAll('[data-test="group-state"]').length).toBeGreaterThan(0);
  await document.fonts.ready;

  expect(groupsWiderThanTheScreen()).toEqual([]);
  expect(document.documentElement.scrollWidth).toBe(document.documentElement.clientWidth);
});

it.each(['vi', 'en'] as const)('keeps the header buttons beside the title on a laptop in %s', async (lang) => {
  await page.viewport(LAPTOP_WIDTH, LAPTOP_HEIGHT);
  localStorage.setItem(LANG_STORAGE_KEY, lang);
  mockApi({
    'GET /admin/grants': NO_GRANTS,
    'GET /users/me/audit': degreeAudit(),
    'GET /notifications/unread-count': { unread: 0 },
    'GET /users/me/onboarding': NOT_STARTED,
  });
  const { pinia, router } = await setup('/audit');
  const host = document.body.appendChild(document.createElement('div'));
  const wrapper = mount(App, { attachTo: host, global: { plugins: [pinia, router] } });
  await expect.poll(() => host.querySelector('[data-test="who"]')).not.toBeNull();
  await document.fonts.ready;

  const box = (selector: string) => host.querySelector(selector)!.getBoundingClientRect();
  expect(box('.head-actions').left).toBeGreaterThan(box('.page-head h1').left);
  expect(box('.head-actions').right).toBeCloseTo(box('.page-head').right, 0);
  wrapper.unmount();
  host.remove();
});

it('draws a course code apart in every state, always in one size', async () => {
  await page.viewport(LAPTOP_WIDTH, LAPTOP_HEIGHT);
  const states: CourseStatus[] = ['passed', 'in_progress', 'not_taken', 'failed'];
  const courses = states.map((status, n) => course(`ZZ30${n}`, { status }));
  mockApi({
    'GET /admin/grants': NO_GRANTS,
    'GET /users/me/audit': degreeAudit({ groups: [group(GROUP_A, 'Nhóm thử', { courses })] }),
    'GET /notifications/unread-count': { unread: 0 },
    'GET /users/me/onboarding': NOT_STARTED,
  });
  const { pinia, router } = await setup('/audit');
  const host = document.body.appendChild(document.createElement('div'));
  const wrapper = mount(App, { attachTo: host, global: { plugins: [pinia, router] } });
  await expect.poll(() => host.querySelector('[data-test="show-all"]')).not.toBeNull();
  host.querySelector<HTMLButtonElement>('[data-test="show-all"]')!.click();
  await expect.poll(() => host.querySelector<HTMLElement>('[data-test="course-ZZ300"]')!.checkVisibility()).toBe(true);
  await document.fonts.ready;

  const codes = [...host.querySelectorAll('.course .code')];
  expect(codes).toHaveLength(states.length);
  expect(new Set(codes.map((code) => `${code.getBoundingClientRect().width.toFixed(2)} x ${code.getBoundingClientRect().height.toFixed(2)}`)).size).toBe(1);
  const look = (code: Element) => { const { backgroundColor, backgroundImage, boxShadow } = getComputedStyle(code, '::before'); return `${backgroundColor} ${backgroundImage} ${boxShadow} ${getComputedStyle(code).color}`; };
  expect(new Set(codes.map(look)).size).toBe(states.length);
  wrapper.unmount();
  host.remove();
});

it('opens what the result covers without moving the page, and gives the focus back on close', async () => {
  await page.viewport(LAPTOP_WIDTH, LAPTOP_HEIGHT);
  mockApi({
    'GET /admin/grants': NO_GRANTS,
    'GET /users/me/audit': degreeAudit(),
    'GET /notifications/unread-count': { unread: 0 },
    'GET /users/me/onboarding': NOT_STARTED,
  });
  const { pinia, router } = await setup('/audit');
  const host = document.body.appendChild(document.createElement('div'));
  const wrapper = mount(App, { attachTo: host, global: { plugins: [pinia, router] } });
  await expect.poll(() => host.querySelector('[data-test="basis-open"]')).not.toBeNull();
  await document.fonts.ready;

  const button = host.querySelector<HTMLButtonElement>('[data-test="basis-open"]')!;
  const boxes = () => [...host.querySelectorAll('.audit-page .page-head, .audit-page .card, [data-test="graduation"] *:not(dialog, dialog *)')].map((part) => {
    const { left, top, width, height } = part.getBoundingClientRect();
    return [left, top, width, height];
  });
  await expect.poll(() => host.querySelector('.audit-page')!.getAnimations({ subtree: true }).length, { interval: SETTLE_CHECK_MS }).toBe(0);
  const before = boxes();
  await userEvent.click(button);
  await expect.poll(() => host.querySelector('dialog[open] [data-test="basis"]')).not.toBeNull();
  expect(boxes()).toEqual(before);
  await userEvent.keyboard('{Escape}');
  await expect.poll(() => host.querySelector('dialog[open]')).toBeNull();
  expect(document.activeElement).toBe(button);
  wrapper.unmount();
  host.remove();
});

it.each([[NARROWEST_SUPPORTED_WIDTH, 'vi'], [NARROWEST_SUPPORTED_WIDTH, 'en'], [LAPTOP_WIDTH, 'vi'], [LAPTOP_WIDTH, 'en']] as const)('shows only the courses found, with the field still in focus, at %i px in %s', async (width, lang) => {
  await page.viewport(width, PHONE_HEIGHT);
  localStorage.setItem(LANG_STORAGE_KEY, lang);
  mockApi({
    'GET /admin/grants': NO_GRANTS,
    'GET /users/me/audit': degreeAudit(),
    'GET /notifications/unread-count': { unread: 0 },
    'GET /users/me/onboarding': NOT_STARTED,
  });
  const { pinia, router } = await setup('/audit');
  const host = document.body.appendChild(document.createElement('div'));
  const wrapper = mount(App, { attachTo: host, global: { plugins: [pinia, router] } });
  await expect.poll(() => host.querySelector('[data-test="audit-search"]')).not.toBeNull();
  await document.fonts.ready;

  const field = host.querySelector<HTMLInputElement>('[data-test="audit-search"]')!;
  field.scrollIntoView({ block: 'start' });
  const seen = (selector: string) => [...host.querySelectorAll<HTMLElement>(selector)].filter((element) => element.checkVisibility({ visibilityProperty: true })).map((element) => element.dataset.test);
  await userEvent.type(field, 'zz101');
  await expect.poll(() => seen('tr.course')).toEqual(['course-ZZ101']);
  expect(seen('[data-test="group"], [data-test="combined"], [data-test="unmatched"]')).toEqual(['group']);
  expect(document.activeElement).toBe(field);
  expect(document.documentElement.scrollWidth).toBe(document.documentElement.clientWidth);
  await userEvent.clear(field);
  await expect.poll(() => seen('[data-test="group"], [data-test="combined"], [data-test="unmatched"]')).toEqual(['group', 'group', 'group', 'combined', 'unmatched']);
  wrapper.unmount();
  host.remove();
});
