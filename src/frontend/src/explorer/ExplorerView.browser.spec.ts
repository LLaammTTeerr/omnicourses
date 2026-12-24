import { mount } from '@vue/test-utils';
import { afterEach, expect, it } from 'vitest';
import { page } from 'vitest/browser';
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

it('suggests scrolling the prerequisite graph only while it overflows', async () => {
  const desktopWidth = 1280;
  const phoneWidth = 360;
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
