import { mount } from '@vue/test-utils';
import { afterEach, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { RouterView } from 'vue-router';
import { LANG_STORAGE_KEY } from '../locale.js';
import { CURRICULUM } from '../plans/testing/fixtures.js';
import '../styles.css';
import { mockApi } from '../testing/fetch.js';
import { setup } from '../testing/signed-in.js';

const CURRICULUM_WITH_EDGE = {
  ...CURRICULUM,
  requirementGroups: CURRICULUM.requirementGroups.map((group) => ({
    ...group,
    courses: group.courses.map((course) => course.code === 'ZZ102' ? { ...course, prerequisites: ['ZZ101'] } : course),
  })),
};

afterEach(() => {
  localStorage.removeItem(LANG_STORAGE_KEY);
});

it('stacks the prerequisite graph on a phone, both courses whole, and suggests scrolling only while it overflows', async () => {
  const desktopWidth = 1280;
  const phoneWidth = 360;
  const shortHeight = 400;
  const viewportHeight = 800;
  localStorage.setItem(LANG_STORAGE_KEY, 'en');
  mockApi({
    'GET /programs': { programs: [{ ...CURRICULUM.program, cohortYears: [2024], offeredCohortYears: [2024] }] },
    'GET /programs/APCS/curricula/2024': CURRICULUM_WITH_EDGE,
    'GET /programs/APCS/curricula/2024/standing': { courses: [] },
  });
  await page.viewport(desktopWidth, viewportHeight);
  const { router, pinia } = await setup('/explorer');
  mount(RouterView, { attachTo: document.body, global: { plugins: [router, pinia] } });
  await page.getByRole('tab', { name: 'Prerequisite graph' }).click();
  const region = page.getByRole('region', { name: 'Prerequisite graph' });
  await expect.element(region).toBeVisible();
  const hint = () => document.getElementById(region.element().getAttribute('aria-describedby')!)?.textContent;
  expect(hint()).not.toContain('Scroll to see more');
  expect(hint()).not.toContain('scroll to see more');

  await page.viewport(phoneWidth, viewportHeight);
  const box = (code: string) => document.querySelector(`[data-test="graph-node-${code}"]`)!.getBoundingClientRect();
  await expect.poll(() => box('ZZ102').top).toBeGreaterThan(box('ZZ101').bottom);
  for (const code of ['ZZ101', 'ZZ102']) {
    expect(box(code).left).toBeGreaterThanOrEqual(0);
    expect(box(code).right).toBeLessThanOrEqual(phoneWidth);
  }
  expect(hint()).not.toContain('Scroll to see more');

  await page.viewport(phoneWidth, shortHeight);
  await expect.poll(hint).toContain('Scroll to see more');
  await page.viewport(desktopWidth, viewportHeight);
  await expect.poll(hint).not.toContain('Scroll to see more');
});

it('focuses the List tab after Back from a focused graph node', async () => {
  localStorage.setItem(LANG_STORAGE_KEY, 'en');
  mockApi({
    'GET /programs': { programs: [{ ...CURRICULUM.program, cohortYears: [2024], offeredCohortYears: [2024] }] },
    'GET /programs/APCS/curricula/2024': CURRICULUM_WITH_EDGE,
    'GET /programs/APCS/curricula/2024/standing': { courses: [] },
  });
  const { router, pinia } = await setup('/explorer?course=ZZ102');
  mount(RouterView, { attachTo: document.body, global: { plugins: [router, pinia] } });

  await page.getByRole('tab', { name: 'Prerequisite graph' }).click();
  const node = page.getByRole('button', { name: /ZZ102/ });
  await expect.element(node).toBeVisible();
  (node.element() as HTMLElement).focus();
  expect(document.activeElement).toBe(node.element());

  router.back();
  const list = page.getByRole('tab', { name: 'List' });
  await expect.element(list).toHaveAttribute('aria-selected', 'true');
  expect(document.activeElement).toBe(list.element());
});

it('plays the entrance of the groups and the drawing of the graph once, not again after a filter or a tab switch', async () => {
  localStorage.setItem(LANG_STORAGE_KEY, 'en');
  mockApi({
    'GET /programs': { programs: [{ ...CURRICULUM.program, cohortYears: [2024], offeredCohortYears: [2024] }] },
    'GET /programs/APCS/curricula/2024': CURRICULUM_WITH_EDGE,
    'GET /programs/APCS/curricula/2024/standing': { courses: [] },
  });
  const entered = new Set<string>();
  const watching = new MutationObserver(() => {
    if (document.querySelector('.ex-group.list-enter-active')) entered.add('groups');
    if (document.querySelector('.graph-canvas.drawing')) entered.add('graph');
  });
  watching.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['class'] });
  const { router, pinia } = await setup('/explorer');
  mount(RouterView, { attachTo: document.body, global: { plugins: [router, pinia], stubs: { transition: false } } });
  await expect.poll(() => entered.has('groups')).toBe(true);
  await expect.poll(() => document.querySelector('.ex-group.list-enter-active')).toBeNull();
  const graphTab = page.getByRole('tab', { name: 'Prerequisite graph' });
  await graphTab.click();
  await expect.poll(() => entered.has('graph')).toBe(true);
  await expect.poll(() => document.querySelector('.graph-canvas.drawing')).toBeNull();
  entered.clear();

  await page.getByRole('tab', { name: 'List' }).click();
  await page.getByRole('group', { name: 'Filter by group' }).getByRole('button').nth(1).click();
  await expect.poll(() => document.querySelectorAll('.ex-groups')).toHaveLength(1);
  await graphTab.click();
  await expect.element(page.getByRole('region', { name: 'Prerequisite graph' })).toBeVisible();
  watching.disconnect();
  expect([...entered]).toEqual([]);
});

it('closes the course drawer on a press outside it', async () => {
  localStorage.setItem(LANG_STORAGE_KEY, 'en');
  mockApi({
    'GET /programs': { programs: [{ ...CURRICULUM.program, cohortYears: [2024], offeredCohortYears: [2024] }] },
    'GET /programs/APCS/curricula/2024': CURRICULUM_WITH_EDGE,
    'GET /programs/APCS/curricula/2024/standing': { courses: [] },
    'GET /courses/ZZ102': { ...CURRICULUM_WITH_EDGE.requirementGroups.flatMap((group) => group.courses).find((course) => course.code === 'ZZ102')!, memberships: [] },
  });
  await page.viewport(1280, 800);
  const { router, pinia } = await setup('/explorer');
  mount(RouterView, { attachTo: document.body, global: { plugins: [router, pinia] } });
  const tile = page.getByRole('button', { name: /ZZ102/ });
  await tile.click();
  await expect.element(page.getByRole('dialog')).toBeVisible();
  await userEvent.click(document.documentElement, { position: { x: 10, y: 10 } });
  await expect.element(page.getByRole('dialog')).not.toBeInTheDocument();
  await expect.element(tile).toHaveFocus();
});

it('shows the top of a closed group, keeps its courses out of reach, and opens it on a press on what shows', async () => {
  localStorage.setItem(LANG_STORAGE_KEY, 'en');
  mockApi({
    'GET /programs': { programs: [{ ...CURRICULUM.program, cohortYears: [2024], offeredCohortYears: [2024] }] },
    'GET /programs/APCS/curricula/2024': CURRICULUM_WITH_EDGE,
    'GET /programs/APCS/curricula/2024/standing': { courses: [] },
  });
  await page.viewport(1280, 800);
  const { router, pinia } = await setup('/explorer');
  mount(RouterView, { attachTo: document.body, global: { plugins: [router, pinia] } });
  await expect.poll(() => document.querySelectorAll('.ex-group')).toHaveLength(2);
  const closed = document.querySelector('.ex-group.closed')!;
  const peek = closed.querySelector('.ex-body')!.getBoundingClientRect();
  expect(peek.height).toBeGreaterThan(48);
  expect(peek.height).toBeLessThan(closed.querySelector('.ex-grid')!.getBoundingClientRect().height);
  const tile = page.getByRole('button', { name: /ZZ414/ });
  expect(tile.element().closest('[inert]')).not.toBeNull();
  await userEvent.click(closed, { position: { x: 60, y: closed.getBoundingClientRect().height - 20 } });
  await expect.poll(() => tile.element().closest('[inert]')).toBeNull();
  await expect.element(page.getByRole('dialog')).not.toBeInTheDocument();
});
