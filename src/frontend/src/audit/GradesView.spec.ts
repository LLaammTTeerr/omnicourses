import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { expect, it, vi } from 'vitest';
import { NO_GRANTS } from '../admin/testing/fixtures.js';
import App from '../App.vue';
import { LANG_STORAGE_KEY, type Lang, useLocale } from '../locale.js';
import { NOT_STARTED } from '../onboarding/api.js';
import { mockApi, status } from '../testing/fetch.js';
import { setup } from '../testing/signed-in.js';
import { statusRegionOf, statusRegions } from '../testing/status-region.js';
import { auditWithCourseInProgress, course, degreeAudit, emptyAudit, GROUP_A, inProgressRow } from './testing/fixtures.js';

let wrapper: VueWrapper | undefined;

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

async function render(answer: unknown = auditWithHistory(), path = '/grades', lang: Lang = 'en', routes: Record<string, unknown> = {}) {
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
  localStorage.setItem(LANG_STORAGE_KEY, lang);
  mockApi({
    ...routes,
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
  await trend[1]!.trigger('click');
  expect(trend[1]!.attributes('aria-pressed')).toBe('false');
  expect(w.get('[data-test="grade-term-filter"]').element).toHaveProperty('value', '');
  expect(w.findAll('[data-test="grade-course"]')).toHaveLength(3);
});

it('exposes one heading for each course, including a retaken course with collapsed attempts', async () => {
  const { w } = await render();
  const courses = w.findAll('[data-test="grade-course"]');
  expect(courses.map((course) => course.findAll('h3').length)).toEqual([1, 1, 1]);
  const retake = courses.find((course) => course.find('details').exists())!;
  expect(retake.get('h3').text()).toContain('ZZ201');
  expect(retake.get('h3').element.closest('summary')).toBeNull();
  expect(retake.get('details').attributes('open')).toBeUndefined();
});

it('matches names and codes, and exposes every returned attempt including multiple in one term', async () => {
  const { w } = await render();
  const regions = statusRegions(w);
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
  const empty = w.get('[data-test="grade-empty"]');
  expect(empty.text()).toBe('No courses match your filters.');
  expect(regions).toContain(statusRegionOf(empty));
  expect(w.find('[data-test="grade-course"]').exists()).toBe(false);
});

it('says on the course that the worse of two attempts in one term counts, as the degree audit does', async () => {
  const [counted, other] = degreeAudit().terms[0]!.attempts;
  const warning = { code: 'same_term_attempts' as const, courseCode: counted!.code, message: '', transcriptCredits: null, curriculumCredits: null };
  const { w } = await render(degreeAudit({ warnings: [warning] }));
  const card = (code: string) => w.findAll('[data-test="grade-course"]').find((item) => item.get('.code').text() === code)!;
  const note = 'several attempts finished in the same term; the worse result counts.';
  expect(card(counted!.code).text()).toContain(note);
  expect(card(other!.code).text()).not.toContain(note);
});

it('uses curriculum names in both languages and keeps recorded names searchable', async () => {
  const base = auditWithHistory();
  const groups = base.groups.map((group) => group.id !== GROUP_A ? group : {
    ...group,
    courses: group.courses.map((entry) => entry.code !== 'ZZ201' ? entry : course('ZZ201', { nameVi: 'Tên chương trình', nameEn: 'Curriculum course name' })),
  });
  const { w } = await render(degreeAudit({ ...base, groups }));
  await w.get('[data-test="grade-search"]').setValue('curriculum course');
  expect(w.get('[data-test="grade-course"] h3').text()).toContain('Curriculum course name');
  useLocale().set('vi');
  await w.get('[data-test="grade-search"]').setValue('hoc phan zz201');
  expect(w.get('[data-test="grade-course"] h3').text()).toContain('Tên chương trình');
});

it('renders non-graded failed attempts with a missing score and matches alternate attempt names', async () => {
  const first = degreeAudit().terms[0]!;
  const original = first.attempts[2]!;
  const renamedFail = { ...original, name: 'Renamed course ZZ201', result: 'fail' as const, grade: null, passed: false };
  const { w } = await render(
    degreeAudit({
      terms: [
        { ...first, attempts: [original] },
        { ...first, term: { year: 2024, number: 2 }, attempts: [renamedFail] },
      ],
    }),
  );
  await w.get('[data-test="grade-search"]').setValue('renamed');
  const course = w.get('[data-test="grade-course"]');
  expect(course.get('summary').text()).toContain('Includes a failed attempt');
  const attempts = course.findAll('[data-test="grade-attempt"]');
  expect(attempts).toHaveLength(2);
  expect(attempts[1]!.text()).toContain('Renamed course ZZ201');
  expect(attempts[1]!.get('[data-test="grade-failed"]').text()).toBe('Not passed');
  expect(attempts[1]!.get('[data-test="grade-score"]').text()).toBe('—');
});

it('offers no grade to try while no course is in progress', async () => {
  const { w } = await render(degreeAudit());
  expect(w.find('[data-test="what-if"]').exists()).toBe(false);
});

it.each([
  {
    lang: 'en',
    typed: '9.5',
    figures: [
      ['Term average', '—', '→ 9.5'],
      ['Accumulated average', '8', '→ 8.38'],
      ['Classification', 'Very good', '→ Excellent'],
    ],
    said: 'Projected: Term average 9.5; Accumulated average 8.38; Classification Excellent',
  },
  {
    lang: 'vi',
    typed: '9,5',
    figures: [
      ['ĐTB học kỳ', '—', '→ 9,5'],
      ['ĐTB tích lũy', '8', '→ 8,38'],
      ['Xếp loại', 'Giỏi', '→ Xuất sắc'],
    ],
    said: 'Dự kiến: ĐTB học kỳ 9,5; ĐTB tích lũy 8,38; Xếp loại Xuất sắc',
  },
] as const)('shows and says what the API answers for the grade a student expects, beside the averages now, in $lang', async ({ lang, typed, figures, said }) => {
  const { w } = await render(auditWithCourseInProgress(), '/grades', lang, {
    'GET /users/me/transcript': { rows: [inProgressRow()] },
    'POST /users/me/audit/preview': auditWithCourseInProgress(9.5, { accumulatedAverage: 8.38, classification: 'excellent' }),
  });
  const shown = () => w.findAll('[data-test="what-if-figure"]').map((figure) => figure.findAll('th, td').map((cell) => cell.text()));
  expect(shown()).toEqual(figures.map(([label, now]) => [label, now, '—']));
  await w.get('[data-test="what-if-grade"]').setValue(typed);
  await expect.poll(shown).toEqual(figures);
  expect(w.get('[data-test="what-if-said"]').text()).toBe(said);
});

it('gives each course in progress one field under its curriculum name, and tells the terms apart when several are in progress', async () => {
  const { terms, ...audit } = auditWithCourseInProgress();
  const [past, current] = terms;
  const retaken = { ...current!.attempts[0]!, code: 'ZZ202' };
  const { w } = await render({ ...audit, terms: [past, current, { ...current!, term: { year: 2026, number: 1 }, attempts: [retaken, retaken] }] });
  const textsOf = (selector: string) => w.get('[data-test="what-if"]').findAll(selector).map((element) => element.text());
  expect(textsOf('h3')).toEqual(['Term 2 2025–2026', 'Term 1 2026–2027']);
  expect(textsOf('label')).toEqual(['Grade ZZ414 Test elective ZZ414', 'Grade ZZ202 Học phần thử ZZ202']);
  expect(textsOf('tbody th')).toEqual(['Term 2 2025–2026 average', 'Term 1 2026–2027 average', 'Accumulated average', 'Classification']);
  useLocale().set('vi');
  await flushPromises();
  expect(textsOf('label')).toEqual(['Điểm ZZ414 Học phần thử ZZ414', 'Điểm ZZ202 Học phần thử ZZ202']);
});

it('reuses the transcript, onboarding, curriculum, and retry guidance when grades are unavailable', async () => {
  const { w } = await render(emptyAudit());
  expect(w.get('[data-test="no-transcript"] a').attributes('href')).toBe('/transcript');
  expect(w.find('[data-test="grade-term-filter"]').exists()).toBe(false);
  w.unmount();
  const blocked = await render(status(409, { statusCode: 409, code: 'onboarding_required', message: 'Finish onboarding' }));
  expect(blocked.w.get('[data-test="onboarding-required"] a').attributes('href')).toBe('/onboarding');
  blocked.w.unmount();
  const missing = await render(status(409, { statusCode: 409, code: 'curriculum_not_found', message: 'No curriculum' }));
  expect(missing.w.get('[data-test="curriculum-not-found"] a').attributes('href')).toBe('/settings');
  missing.w.unmount();
  vi.spyOn(console, 'error').mockImplementation(() => {});
  let failedOnce = false;
  const retried = await render(() => {
    if (!failedOnce) {
      failedOnce = true;
      return status(503)();
    }
    return Response.json(degreeAudit());
  });
  expect(retried.w.get('[data-test="load-failed"]').text()).toContain('The degree audit could not be loaded.');
  await retried.w.get('[data-test="load-failed"] button').trigger('click');
  await flushPromises();
  expect(document.activeElement).toBe(retried.w.get('h1').element);
  expect(retried.w.findAll('[data-test="grade-term"]')).toHaveLength(1);
});
