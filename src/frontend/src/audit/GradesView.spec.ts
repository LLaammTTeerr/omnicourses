import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { expect, it, vi } from 'vitest';
import { NO_GRANTS } from '../admin/testing/fixtures.js';
import App from '../App.vue';
import { LANG_STORAGE_KEY, type Lang, useLocale } from '../locale.js';
import { NOT_STARTED } from '../onboarding/api.js';
import { mockApi, status } from '../testing/fetch.js';
import { setup } from '../testing/signed-in.js';
import { statusRegionOf, statusRegions } from '../testing/status-region.js';
import { chooseOption } from '../testing/select.js';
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

it('counts the headline figures up, with the final value there for a screen reader', async () => {
  const { w } = await render(degreeAudit());
  expect(w.findAll('.overview .count-up .sr-only').map((figure) => figure.text())).toEqual(['8.00', '8']);
});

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

const sectionsOf = (w: VueWrapper) => w.findAll('[data-test="grade-term"]').map((row) => [row.get('th').text(), row.get('[data-test="grade-term-average"]').text()]);
const codesOf = (w: VueWrapper) => w.findAll('[data-test="grade-course"] h3 .code').map((code) => code.text());
const word = (text: string) => text.replace(/\s+/g, ' ');

it('groups the courses by the term whose result counts, newest first, and filters by term', async () => {
  const { w } = await render();
  expect(sectionsOf(w)).toEqual([['Term 1 2024–2025', 'Average 7.75']]);
  await chooseOption(w.get('[data-test="grade-term-filter"]'), 'Term 1 2025–2026');
  expect(sectionsOf(w)).toEqual([['Term 1 2025–2026', '']]);
  expect(w.get('[data-test="grade-result"]').text()).toBe('In progress');
  await chooseOption(w.get('[data-test="grade-term-filter"]'), 'Term 3 2024–2025');
  expect(sectionsOf(w)).toEqual([['Term 3 2024–2025', 'Average 0.00']]);
  expect(w.get('[data-test="grade-result"]').text()).toBe('Failed 0.0');
  await chooseOption(w.get('[data-test="grade-term-filter"]'), 'All terms');
  expect(w.findAll('[data-test="grade-course"]')).toHaveLength(3);
});

it('draws the averages as a line with a value at each point only from three terms with an average on', async () => {
  const first = degreeAudit().terms[0]!;
  const termsOf = (averages: (number | null)[]) => averages.map((average, i) => ({ ...first, term: { year: 2023 + i, number: 1 as const }, average }));
  const two = await render(degreeAudit({ terms: termsOf([7, null, 8]) }));
  expect(two.w.find('[data-test="grade-trend"]').exists()).toBe(false);
  two.w.unmount();
  const { w } = await render(degreeAudit({ terms: termsOf([7, 0, 8.25]) }));
  const points = w.findAll('[data-test="grade-point"]').map((point) => point.text());
  expect(points).toHaveLength(3);
  for (const [i, value] of ['7.00', '0.00', '8.25'].entries()) expect(points[i]).toContain(value);
});

it('sorts by a column, says so with aria-sort, turns around, and goes back to the terms', async () => {
  const { w } = await render(degreeAudit());
  const button = w.get('[data-test="sort-grade"]');
  const header = () => button.element.closest('th')!.getAttribute('aria-sort');
  expect(header()).toBe('none');
  await button.trigger('click');
  expect([header(), codesOf(w)[0], w.find('[data-test="grade-term"]').exists()]).toEqual(['descending', 'ZZ201', false]);
  await button.trigger('click');
  expect([header(), codesOf(w)[0]]).toEqual(['ascending', 'ZZ201']);
  await button.trigger('click');
  expect([header(), w.find('[data-test="grade-term"]').exists()]).toEqual(['none', true]);
  await w.get('[data-test="sort-credits"]').trigger('click');
  expect(codesOf(w).at(-1)).toBe('ZZ090');
  await w.get('[data-test="sort-course"]').trigger('click');
  expect(codesOf(w)).toEqual(['ZZ090', 'ZZ101', 'ZZ201']);
});

it('exposes one heading for each course, including a retaken course with folded attempts', async () => {
  const { w } = await render();
  const courses = w.findAll('[data-test="grade-course"]');
  expect(courses.map((course) => course.findAll('h3').length)).toEqual([1, 1, 1]);
  const retake = courses.find((course) => course.find('[data-test="grade-attempts"]').exists())!;
  expect(retake.get('h3').text()).toContain('ZZ201');
  expect(retake.get('h3').element.closest('button')).toBeNull();
  expect(retake.get('[data-test="grade-attempts"]').attributes()).toMatchObject({ 'aria-expanded': 'false', 'aria-label': 'Attempts at ZZ201' });
  expect(w.find('[data-test="grade-attempt"]').exists()).toBe(false);
});

it('matches names and codes, and exposes every returned attempt including multiple in one term', async () => {
  const { w } = await render();
  const regions = statusRegions(w);
  const search = w.get('[data-test="grade-search"]');
  await search.setValue('hoc phan zz201');
  const course = w.get('[data-test="grade-course"]');
  expect(course.text()).toContain('4 attempts');
  await course.get('[data-test="grade-attempts"]').trigger('click');
  const rows = w.findAll('[data-test="grade-attempt"]');
  expect(rows).toHaveLength(4);
  expect(rows.map((row) => word(row.get('.outcome').text()))).toEqual(['Passed 8.0', 'Failed 4.0', 'Failed 0.0', 'In progress']);
  await search.setValue('zz101');
  expect(w.get('[data-test="grade-result"]').text()).toBe('Exempt');
  await search.setValue('zz090');
  expect(w.get('[data-test="grade-result"]').text()).toBe('Passed');
  await search.setValue('zz999');
  const empty = w.get('[data-test="grade-empty"]');
  expect(empty.text()).toBe('No course matches.');
  expect(regions).toContain(statusRegionOf(empty));
  expect(w.find('[data-test="grade-course"]').exists()).toBe(false);
});

it('says on the course that the worse of two attempts in one term counts, as the degree audit does', async () => {
  const [counted, other] = degreeAudit().terms[0]!.attempts;
  const warning = { code: 'same_term_attempts' as const, courseCode: counted!.code, message: '', transcriptCredits: null, curriculumCredits: null };
  const { w } = await render(degreeAudit({ warnings: [warning] }));
  const card = (code: string) => w.findAll('[data-test="grade-course"]').find((item) => item.get('.code').text() === code)!;
  const note = 'taken more than once in one term. The lower result counts.';
  expect(card(counted!.code).text()).toContain(note);
  expect(card(other!.code).text()).not.toContain(note);
});

it('shows the note on two attempts only on the term they finished in, not on an earlier one (#851)', async () => {
  const [first] = degreeAudit().terms;
  const attempt = first!.attempts[0]!;
  const terms = [
    { ...first!, term: { year: 2024, number: 1 as const }, attempts: [attempt] },
    { ...first!, term: { year: 2025, number: 1 as const }, attempts: [attempt, attempt] },
  ];
  const warning = { code: 'same_term_attempts' as const, courseCode: attempt.code, message: '', transcriptCredits: null, curriculumCredits: null };
  const { w } = await render(degreeAudit({ terms, warnings: [warning] }));
  const note = 'taken more than once in one term';
  await chooseOption(w.get('[data-test="grade-term-filter"]'), 'Term 1 2024–2025');
  expect(w.get('[data-test="grade-course"]').text()).not.toContain(note);
  await chooseOption(w.get('[data-test="grade-term-filter"]'), 'Term 1 2025–2026');
  expect(w.get('[data-test="grade-course"]').text()).toContain(note);
});

it('marks a course outside the curriculum as not counted, and no other', async () => {
  const first = degreeAudit().terms[0]!;
  const outside = { ...first.attempts[2]!, code: 'ZZ999', name: 'Synthetic outside course', requirementGroupId: null };
  const { w } = await render(degreeAudit({ terms: [{ ...first, attempts: [...first.attempts, outside] }] }));
  const marked = w.findAll('[data-test="grade-course"]').filter((row) => row.find('[data-test="grade-outside"]').exists());
  expect(marked.map((row) => row.get('.code').text())).toEqual(['ZZ999']);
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
  await course.get('[data-test="grade-attempts"]').trigger('click');
  const attempts = w.findAll('[data-test="grade-attempt"]');
  expect(attempts).toHaveLength(2);
  expect(attempts[1]!.text()).toContain('Renamed course ZZ201');
  expect(attempts[1]!.get('.outcome').text()).toBe('Failed');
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
      ['Term average', '–', '9.50'],
      ['Cumulative GPA', '8.00', '8.38'],
      ['Classification', 'Very good', 'Excellent'],
    ],
    said: 'Projected: Term average 9.50; Cumulative GPA 8.38; Classification Excellent',
  },
  {
    lang: 'vi',
    typed: '9,5',
    figures: [
      ['ĐTB học kỳ', '–', '9,50'],
      ['GPA tích lũy', '8,00', '8,38'],
      ['Xếp loại', 'Giỏi', 'Xuất sắc'],
    ],
    said: 'Dự kiến: ĐTB học kỳ 9,50; GPA tích lũy 8,38; Xếp loại Xuất sắc',
  },
] as const)('shows and says what the API answers for the grade a student expects, beside the averages now, in $lang', async ({ lang, typed, figures, said }) => {
  const { w } = await render(auditWithCourseInProgress(), '/grades', lang, {
    'GET /users/me/transcript': { rows: [inProgressRow()] },
    'POST /users/me/audit/preview': auditWithCourseInProgress(9.5, { accumulatedAverage: 8.38, classification: 'excellent' }),
  });
  const shown = () => w.findAll('[data-test="what-if-figure"]').map((figure) => figure.findAll('th, td').map((cell) => cell.text()));
  expect(shown()).toEqual(figures.map(([label, now]) => [label, now, '–']));
  await w.get('[data-test="what-if-grade"]').setValue(typed);
  await expect.poll(shown).toEqual(figures);
  expect(w.get('[data-test="what-if-said"]').text()).toBe(said);
});

it('rolls each projected average from the one before it, never from zero', async () => {
  let asked = 0;
  const { w } = await render(auditWithCourseInProgress(), '/grades', 'en', {
    'GET /users/me/transcript': { rows: [inProgressRow()] },
    'POST /users/me/audit/preview': () => Response.json(asked++ ? auditWithCourseInProgress(6, { accumulatedAverage: 7.5 }) : auditWithCourseInProgress(9.5, { accumulatedAverage: 8.38 })),
  });
  const projected = () => w.findAll('[data-test="what-if-figure"] .counting').map((figure) => figure.attributes());
  const type = async (grade: string, settled: string[]) => {
    await w.get('[data-test="what-if-grade"]').setValue(grade);
    let first: string[] = [];
    await expect.poll(() => {
      const now = projected();
      if (!first.length) first = now.map((figure) => figure['data-shown']!);
      return now.map((figure) => figure['data-settled']);
    }, { interval: 1 }).toEqual(settled);
    return first.map(Number);
  };
  const [, gpa] = await type('9.5', ['9.50', '8.38']);
  expect(gpa).toBeGreaterThanOrEqual(8);
  await expect.poll(() => projected().map((figure) => figure['data-shown'])).toEqual(['9.50', '8.38']);
  const [termAverage] = await type('6', ['6.00', '7.50']);
  expect(termAverage).toBeGreaterThan(6);
});

it('gives each course in progress one field under its curriculum name, and tells the terms apart when several are in progress', async () => {
  const { terms, ...audit } = auditWithCourseInProgress();
  const [past, current] = terms;
  const retaken = { ...current!.attempts[0]!, code: 'ZZ202' };
  const { w } = await render({ ...audit, terms: [past, current, { ...current!, term: { year: 2026, number: 1 }, attempts: [retaken, retaken] }] });
  const textsOf = (selector: string) => w.get('[data-test="what-if"]').findAll(selector).map((element) => element.text());
  expect(textsOf('h3')).toEqual(['Term 2 2025–2026', 'Term 1 2026–2027']);
  expect(textsOf('label')).toEqual(['Grade ZZ414 Test elective ZZ414', 'Grade ZZ202 Học phần thử ZZ202']);
  expect(textsOf('tbody th')).toEqual(['Term 2 2025–2026 average', 'Term 1 2026–2027 average', 'Cumulative GPA', 'Classification']);
  useLocale().set('vi');
  await flushPromises();
  expect(textsOf('label')).toEqual(['Điểm ZZ414 Học phần thử ZZ414', 'Điểm ZZ202 Học phần thử ZZ202']);
});

it('reuses the transcript, onboarding, curriculum, and retry guidance when grades are unavailable', async () => {
  const { w } = await render(emptyAudit());
  expect(w.get('[data-test="no-transcript"]').text()).toContain('Add your transcript to see your grades');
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
  expect(retried.w.get('.load-failed').text()).toContain('Could not load your degree audit.');
  await retried.w.get('.load-failed button').trigger('click');
  await flushPromises();
  expect(document.activeElement).toBe(retried.w.get('h1').element);
  expect(retried.w.findAll('[data-test="grade-term"]')).toHaveLength(1);
});
