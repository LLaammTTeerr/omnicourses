import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { afterEach, expect, it } from 'vitest';
import type { CurriculumCourse } from '../curriculum/api.js';
import { useLocale } from '../locale.js';
import { mockApi } from '../testing/fetch.js';
import { setup } from '../testing/signed-in.js';
import CourseDrawer from './CourseDrawer.vue';

const course = (code: string, extra: Partial<CurriculumCourse> = {}): CurriculumCourse => ({
  code,
  nameVi: `Môn ${code}`,
  nameEn: `Course ${code}`,
  credits: 4,
  theoryPeriods: 40,
  labPeriods: 30,
  exercisePeriods: null,
  projectPeriods: 0,
  prerequisites: [],
  offeringTerms: null,
  registrationRule: null,
  ...extra,
});

let wrapper: VueWrapper | undefined;
afterEach(() => wrapper?.unmount());

async function open(shown: CurriculumCourse, unlocks: CurriculumCourse[] = []): Promise<VueWrapper> {
  mockApi({ [`GET /courses/${shown.code}`]: { ...shown, memberships: [] } });
  const { pinia, router } = await setup('/explorer');
  useLocale().set('en');
  const known = [course('ZZ100'), ...unlocks];
  wrapper = mount(CourseDrawer, {
    attachTo: document.body,
    global: { plugins: [pinia, router] },
    props: {
      course: shown,
      cohortYear: 2024,
      group: 'core',
      curriculumCode: 'APCS2024',
      standing: null,
      unlocks,
      courseOf: (code: string) => known.find((item) => item.code === code) ?? null,
      schoolTextOf: () => null,
      groupOf: (code: string) => (code === 'ZZ100' ? 'math' : null),
    },
  });
  await flushPromises();
  return wrapper;
}

it('draws the way from the prerequisites through the course to what it opens up, each course in its group colour', async () => {
  const w = await open(course('ZZ200', { prerequisites: ['ZZ100'] }), [course('ZZ300')]);
  const path = w.get('[data-test="course-path"]');
  expect(path.findAll('.code').map((code) => code.text())).toEqual(['ZZ100 Course ZZ100', 'ZZ200', 'ZZ300 Course ZZ300']);
  expect(path.get('[data-test="open-ZZ100"]').classes()).toContain('g-math');
  expect(path.findAll('.path-here .icon')).toHaveLength(2);
  await path.get('[data-test="open-ZZ300"]').trigger('click');
  expect(w.emitted('open')).toEqual([['ZZ300']]);
});

it('shows a dash for no prerequisite, and leaves an unrecorded row to screen readers so that unknown never looks like none', async () => {
  const none = await open(course('ZZ200'));
  expect(none.find('[data-test="course-path"]').exists()).toBe(false);
  expect(none.get('[data-test="no-prerequisites"]').classes()).not.toContain('sr-only');
  expect(none.get('[data-test="no-prerequisites"] .none').attributes('title')).toBe('No prerequisite');
  none.unmount();

  const unknown = await open(course('ZZ200', { prerequisites: null }));
  for (const row of ['no-prerequisites', 'offering-terms']) {
    expect(unknown.get(`[data-test="${row}"]`).classes()).toContain('sr-only');
    expect(unknown.get(`[data-test="${row}"]`).text()).toBe('Not recorded yet');
  }
});

it('splits the class hours bar in proportion, with the full words for screen readers', async () => {
  const w = await open(course('ZZ200'));
  const hours = w.get('[data-test="class-hours"]');
  expect(hours.findAll<HTMLElement>('.hours-bar i').map((part) => part.element.style.flexGrow)).toEqual(['40', '30']);
  expect(hours.get('.sr-only').text()).toBe('Lecture 40 · Lab 30');
  expect(hours.findAll('.hours-key b').map((figure) => figure.text())).toEqual(['40', '30']);
});
