import { mount, type VueWrapper } from '@vue/test-utils';
import { afterEach, expect, it, vi } from 'vitest';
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

let wrapper: VueWrapper | undefined;

afterEach(() => {
  wrapper?.unmount();
  wrapper = undefined;
  localStorage.removeItem(LANG_STORAGE_KEY);
  vi.restoreAllMocks();
});

it('focuses the List tab after Back from a focused graph node', async () => {
  localStorage.setItem(LANG_STORAGE_KEY, 'en');
  mockApi({
    'GET /programs': { programs: [{ ...CURRICULUM.program, cohortYears: [2024], offeredCohortYears: [2024] }] },
    'GET /programs/APCS/curricula/2024': CURRICULUM_WITH_EDGE,
    'GET /programs/APCS/curricula/2024/standing': { courses: [] },
  });
  const { router, pinia } = await setup('/explorer?course=ZZ102');
  wrapper = mount(RouterView, { attachTo: document.body, global: { plugins: [router, pinia] } });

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
