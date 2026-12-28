import { mount } from '@vue/test-utils';
import { expect, it } from 'vitest';
import { page } from 'vitest/browser';
import type { Program } from '../curriculum/api.js';
import '../styles.css';
import { mockApi } from '../testing/fetch.js';
import { chooseOption } from '../testing/select.js';
import { setup } from '../testing/signed-in.js';
import StudySettings from './StudySettings.vue';
import { onboarding } from './testing/fixtures.js';

const ROOM_FOR_TWO_FIELDS = 760;
const PHONE = 360;
const HEIGHT = 800;
const GOAL_FIELDS = ['#study-graduation', '#study-credits', '#study-internship'];
const LONG_NAMED: Program = {
  code: 'APCS',
  nameVi: 'Chương trình Tiên tiến thử với một cái tên dài hơn một dòng',
  nameEn: null,
  faculty: null,
  trainingType: 'advanced',
  cohortYears: [2024],
  offeredCohortYears: [2024],
};

it('starts the cohort at the same height as a program whose name takes two lines', async () => {
  await page.viewport(ROOM_FOR_TWO_FIELDS, HEIGHT);
  mockApi({ 'GET /programs': { programs: [LONG_NAMED] }, 'GET /users/me/onboarding': onboarding() });
  const { pinia, router } = await setup('/settings');
  const w = mount(StudySettings, { attachTo: document.body, global: { plugins: [pinia, router] } });
  const boxes = () => w.findAll('.study-program [role="combobox"]').map(({ element }) => element.getBoundingClientRect());
  await expect.poll(() => boxes().length).toBe(2);
  const [program, cohort] = boxes();
  expect(program!.height).toBeGreaterThan(cohort!.height);
  expect(cohort!.left).toBeGreaterThan(program!.right);
  expect(cohort!.top).toBe(program!.top);
});

it.each([
  { width: ROOM_FOR_TWO_FIELDS, rows: 1 },
  { width: PHONE, rows: GOAL_FIELDS.length },
])('puts the three goals on $rows row(s) at $width px, and does not move the save button for a message', async ({ width, rows }) => {
  await page.viewport(width, HEIGHT);
  mockApi({ 'GET /programs': { programs: [{ ...LONG_NAMED, cohortYears: [2024, 2025], offeredCohortYears: [2024, 2025] }] }, 'GET /users/me/onboarding': onboarding() });
  const { pinia, router } = await setup('/settings', { onboarded: onboarding() });
  const w = mount(StudySettings, { attachTo: document.body, global: { plugins: [pinia, router] } });
  await expect.poll(() => w.find('#study-credits').exists()).toBe(true);
  expect(new Set(GOAL_FIELDS.map((id) => w.get(id).element.getBoundingClientRect().top)).size).toBe(rows);
  const saveTop = () => w.get('button[type="submit"]').element.getBoundingClientRect().top;
  const before = saveTop();
  await chooseOption(w.findAll('.study-program [role="combobox"]')[1]!, 'Khóa 2025');
  await expect.poll(() => w.find('[data-test="audit-changes"]').exists()).toBe(true);
  expect(saveTop()).toBe(before);
  w.unmount();
});
