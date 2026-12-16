import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { afterEach, expect, it, vi } from 'vitest';
import { NO_GRANTS } from '../admin/testing/fixtures.js';
import App from '../App.vue';
import { LANG_STORAGE_KEY } from '../locale.js';
import { NOT_STARTED } from '../onboarding/api.js';
import { mockApi, status } from '../testing/fetch.js';
import { setup } from '../testing/signed-in.js';
import { degreeAudit, emptyAudit } from './testing/fixtures.js';

let wrapper: VueWrapper | undefined;

afterEach(() => {
  wrapper?.unmount();
  wrapper = undefined;
  localStorage.clear();
  sessionStorage.clear();
  vi.restoreAllMocks();
});

function auditWithHistory() {
  const first = degreeAudit().terms[0]!;
  const attempt = first.attempts[2]!;
  return degreeAudit({
    terms: [
      { ...first, attempts: [...first.attempts, { ...attempt, grade: 4, passed: false }] },
      { ...first, term: { year: 2024, number: 3 }, average: 0, attempts: [{ ...attempt, grade: 0, passed: false }] },
      {
        ...first,
        term: { year: 2025, number: 1 },
        average: null,
        attempts: [{ ...attempt, grade: null, result: 'in_progress', passed: false, inProgress: true }],
      },
    ],
  });
}

async function render(answer: unknown = auditWithHistory(), path = '/grades') {
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
  localStorage.setItem(LANG_STORAGE_KEY, 'en');
  mockApi({
    'GET /admin/grants': NO_GRANTS,
    'GET /users/me/audit': answer,
    'GET /notifications/unread-count': { unread: 0 },
    'GET /users/me/onboarding': NOT_STARTED,
  });
  const { pinia, router } = await setup(path);
  wrapper = mount(App, { attachTo: document.body, global: { plugins: [pinia, router] } });
  await flushPromises();
  return { w: wrapper, router };
}

it('opens Grades from the degree audit and returns to the audit', async () => {
  const { w, router } = await render(degreeAudit(), '/audit');
  await w.get('main a[href="/grades"]').trigger('click');
  await flushPromises();
  await expect.poll(() => router.currentRoute.value.name).toBe('grades');
  expect(w.get('h1').text()).toBe('Grades');
  await w.get('main a[href="/audit"]').trigger('click');
  await expect.poll(() => router.currentRoute.value.name).toBe('audit');
  await flushPromises();
  expect(w.get('h1').text()).toBe('Degree audit');
});

it('uses recorded averages including zero and narrows attempts by recorded term', async () => {
  const { w } = await render();
  const trend = w.findAll('[data-test="grade-term"]');
  expect(trend.map((button) => button.get('span').text())).toEqual(['Term 1 2024–2025', 'Term 3 2024–2025', 'Term 1 2025–2026']);
  expect(trend.map((button) => button.get('.trend-score').text())).toEqual(['7.75', '0', 'No average']);
  expect(trend[1]!.get('.meter i').attributes('style')).toBe('width: 0%;');
  expect(trend[2]!.find('.meter').exists()).toBe(false);
  await trend[2]!.trigger('click');
  expect(trend[2]!.attributes('aria-pressed')).toBe('true');
  expect(w.get('[data-test="grade-term-filter"]').element).toHaveProperty('value', '2025-1');
  expect(w.findAll('[data-test="grade-attempt"]')).toHaveLength(1);
  expect(w.get('[data-test="grade-attempt"]').text()).toContain('In progress');
  expect(w.find('[data-test="grade-failed"]').exists()).toBe(false);
  await w.get('[data-test="grade-term-filter"]').setValue('2024-3');
  const row = w.get('[data-test="grade-attempt"]');
  expect(row.get('[data-test="grade-score"]').text()).toBe('0');
  expect(row.get('[data-test="grade-failed"]').text()).toBe('Not passed');
});

it('matches names and codes, and exposes every returned attempt including multiple in one term', async () => {
  const { w } = await render();
  const search = w.get('[data-test="grade-search"]');
  await search.setValue('hoc phan zz201');
  const course = w.get('[data-test="grade-course"]');
  const details = course.get('details');
  expect(details.attributes('open')).toBeUndefined();
  expect(details.get('summary').text()).toContain('4 attempts');
  expect(details.get('summary').text()).toContain('Includes a failed attempt');
  const rows = course.findAll('[data-test="grade-attempt"]');
  expect(rows).toHaveLength(4);
  expect(rows.map((row) => row.get('[data-test="grade-score"]').text())).toEqual(['8', '4', '0', '—']);
  await search.setValue('zz101');
  expect(w.get('[data-test="grade-attempt"]').text()).toContain('Exempt');
  await search.setValue('zz090');
  expect(w.get('[data-test="grade-attempt"]').text()).toContain('Passed');
  await search.setValue('zz999');
  expect(w.get('[data-test="grade-empty"]').text()).toBe('No courses match your filters.');
  expect(w.find('[data-test="grade-course"]').exists()).toBe(false);
});

it('reuses the transcript and onboarding guidance when grades are unavailable', async () => {
  const { w } = await render(emptyAudit());
  expect(w.get('[data-test="no-transcript"] a').attributes('href')).toBe('/transcript');
  expect(w.find('[data-test="grade-term-filter"]').exists()).toBe(false);
  w.unmount();
  const blocked = await render(status(409, { statusCode: 409, code: 'onboarding_required', message: 'Finish onboarding' }));
  expect(blocked.w.get('[data-test="onboarding-required"] a').attributes('href')).toBe('/onboarding');
});
