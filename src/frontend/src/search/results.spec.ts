import { describe, expect, it } from 'vitest';
import { courseStateOf, RESULTS_PER_GROUP, RESULTS_WHEN_ALONE, resultGroups, type SearchCourse, type SearchLists } from './results.js';
import { SCREENS, SEARCH_GUIDES } from './testing/fixtures.js';

const COURSE_COUNT = 10;
const COURSES: SearchCourse[] = Array.from({ length: COURSE_COUNT }, (_, i) => ({
  course: { code: `ZZ10${i}`, nameVi: `Môn thử ${i}`, nameEn: `Test course ${i}` },
  group: 'core',
  standing: null,
}));
const lists = (overrides: Partial<SearchLists> = {}): SearchLists => ({ screens: SCREENS, courses: COURSES, guides: SEARCH_GUIDES, coursesLoading: false, guidesLoading: false, ...overrides });
const outline = (groups: ReturnType<typeof resultGroups>) => groups.map(({ id, results, rest }) => [id, results.map((result) => result.id), rest]);

describe('resultGroups', () => {
  it('shows every screen before anything is typed, after what was opened last', () => {
    const screens = ['screens', SCREENS.map((screen) => `screen-${screen.route}`), 0];
    expect(outline(resultGroups(' ', lists(), []))).toEqual([screens]);
    expect(outline(resultGroups('', lists(), ['guide-zz-fees', 'course-ZZ103']))).toEqual([['recent', ['guide-zz-fees', 'course-ZZ103'], 0], screens]);
  });

  it('leaves out something opened that is in no list any more', () => {
    expect(resultGroups('', lists({ courses: null }), ['course-ZZ103']).map((group) => group.id)).toEqual(['screens']);
  });

  it('limits a group and counts the rest, with room for more when it is the only one', () => {
    const sizes = (query: string) => resultGroups(query, lists(), []).map(({ id, results, rest }) => [id, results.length, rest]);
    expect(sizes('zz10')).toEqual([['courses', RESULTS_WHEN_ALONE, COURSE_COUNT - RESULTS_WHEN_ALONE]]);
    expect(sizes('thu')).toEqual([['courses', RESULTS_PER_GROUP, COURSE_COUNT - RESULTS_PER_GROUP], ['guides', SEARCH_GUIDES.length, 0]]);
  });

  it('finds a screen, a course and a guide by its name in the other language', () => {
    const ids = (query: string) => resultGroups(query, lists(), []).flatMap((group) => group.results.map((result) => result.id));
    expect(ids('dashboard')).toEqual(['screen-dashboard']);
    expect(ids('test course 3')).toEqual(['course-ZZ103']);
    expect(ids('reset')).toEqual(['guide-zz-reset']);
  });

  it('keeps a place for a list that is still loading, only while something is typed', () => {
    const waiting = lists({ courses: null, coursesLoading: true });
    expect(resultGroups('zz', waiting, [])).toEqual([{ id: 'courses', results: [], rest: 0, loading: true }]);
    expect(resultGroups('', waiting, []).map((group) => group.id)).toEqual(['screens']);
  });
});

describe('courseStateOf', () => {
  const standing = { transcriptStatus: null, readiness: null, missingPrerequisites: [] };

  it.each([['passed', 'passed'], ['in_progress', 'inProgress'], ['failed', 'failed']] as const)('shows %s from the transcript before what the course needs', (transcriptStatus, kind) => {
    expect(courseStateOf({ transcriptStatus, readiness: 'locked', missingPrerequisites: ['ZZ101'] })).toEqual({ kind });
  });

  it('names the first missing prerequisite and counts the others', () => {
    expect(courseStateOf({ ...standing, readiness: 'locked', missingPrerequisites: ['ZZ101', 'ZZ102'] })).toEqual({ kind: 'locked', courseCode: 'ZZ101', others: 1 });
  });

  it('says a course was not taken only when the server answered', () => {
    expect(courseStateOf(standing)).toEqual({ kind: 'notTaken' });
    expect(courseStateOf({ ...standing, readiness: 'available' })).toEqual({ kind: 'notTaken' });
    expect(courseStateOf(null)).toBeNull();
  });
});
