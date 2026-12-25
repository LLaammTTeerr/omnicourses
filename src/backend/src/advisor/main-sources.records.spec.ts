import { describe, expect, it } from 'vitest';
import type { CurriculumService } from '../curriculum/curriculum.service.js';
import type { OnboardingService } from '../onboarding/onboarding.service.js';
import type { PlansService } from '../plans/plans.service.js';
import type { RulesService } from '../rules/rules.service.js';
import type { TranscriptService } from '../transcript/transcript.service.js';
import { CatalogCourseSource, PlanCheckSource, StudentRecordSource } from './main-sources.js';
import { TEST_USER_ID } from './testing/advisor-test-kit.js';

describe('StudentRecordSource', () => {
  it("reads the signed-in student's program, cohort and transcript rows, and keeps only the course fields of each row", async () => {
    const asked: string[] = [];
    const onboarding = {
      answersFor: async (userId: string) => (asked.push(`answers:${userId}`), { program: 'APCS', cohort: 2024, onboarded: true }),
    } as unknown as OnboardingService;
    const transcript = {
      rowsFor: async (userId: string) => (
        asked.push(`rows:${userId}`),
        [{ id: 'zz-row', userId, courseCode: 'ZZA101', credits: 4, result: 'graded', grade: 7.5, term: { year: 2025, number: 1 }, createdAt: new Date(0) }]
      ),
    } as unknown as TranscriptService;
    expect(await new StudentRecordSource(onboarding, transcript).recordFor(TEST_USER_ID)).toEqual({
      program: 'APCS',
      cohort: 2024,
      courses: [{ code: 'ZZA101', credits: 4, result: 'graded', grade: 7.5, term: { year: 2025, number: 1 } }],
    });
    expect(asked.sort()).toEqual([`answers:${TEST_USER_ID}`, `rows:${TEST_USER_ID}`]);
  });
});

describe('CatalogCourseSource', () => {
  const COURSE = { code: 'ZZA101', nameVi: 'Môn thử', nameEn: 'Test course', credits: 4 };
  const curriculum = {
    findCourse: async (code: string) => (code === COURSE.code ? COURSE : null),
    catalogCourses: async (codes: readonly string[]) => new Map(codes.filter((c) => c === COURSE.code).map((c) => [c, COURSE])),
  } as unknown as CurriculumService;

  it('finds a course by its code in the curriculum, and nothing for an unknown code', async () => {
    const source = new CatalogCourseSource(curriculum);
    expect(await source.find(COURSE.code)).toEqual(COURSE);
    expect(await source.find('ZZZ999')).toBeNull();
  });

  it('says which of the codes asked about are in the catalogue', async () => {
    expect(await new CatalogCourseSource(curriculum).inCatalogue([COURSE.code, 'ZZZ999'])).toEqual(new Set([COURSE.code]));
  });
});

describe('PlanCheckSource requirement names', () => {
  const issue = (requirementGroupId: string | null, combinedMinimumId: string | null, message: string) => ({
    code: 'requirement_not_covered',
    courseCode: null,
    requirementGroupId,
    combinedMinimumId,
    message,
    citation: 'x',
  });

  it('names each issue after its own requirement group or combined minimum, and leaves the others unnamed', async () => {
    const plans = { list: async () => [{ id: 'p1' }], get: async (_userId: string, id: string) => ({ id, terms: [] }) } as unknown as PlansService;
    const rules = {
      currentTerm: () => ({ year: 2025, number: 1 }),
      issuesFor: async () => ({
        issues: [issue('zz-g2', null, 'group'), issue(null, 'zz-m2', 'combined'), issue(null, null, 'plain')],
        coverage: {
          groups: [
            { id: 'zz-g1', name: 'Synthetic core' },
            { id: 'zz-g2', name: 'Synthetic electives' },
          ],
          combinedMinimums: [
            { id: 'zz-m1', name: 'Synthetic science total' },
            { id: 'zz-m2', name: 'Synthetic free total' },
          ],
        },
      }),
    } as unknown as RulesService;
    const result = (await new PlanCheckSource(plans, rules).issuesFor(TEST_USER_ID)) as { result: { issues: { message: string; requirementName: string | null }[] } };
    expect(result.result.issues.map((i) => [i.message, i.requirementName])).toEqual([
      ['group', 'Synthetic electives'],
      ['combined', 'Synthetic free total'],
      ['plain', null],
    ]);
  });
});
