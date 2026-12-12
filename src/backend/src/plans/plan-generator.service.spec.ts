import { describe, expect, it } from 'vitest';
import { validateStrict } from '../common/api-requests.js';
import { Clock } from '../config/clock.js';
import type { CurriculumService } from '../curriculum/curriculum.service.js';
import type { PlanningOutcome, RulesService } from '../rules/rules.service.js';
import { zzCurriculum } from '../rules/testing/fixtures.js';
import type { TermDto } from '../terms/term.dto.js';
import { GeneratePlanDto } from './plan-generator.dto.js';
import { GOAL_TERM_WINDOW_RULE, PlanGeneratorService } from './plan-generator.service.js';

const USER_ID = '00000000-0000-4000-8000-0000000000aa';
const TODAY = new Date('2026-12-07T05:00:00Z');
const CURRENT_TERM = { year: 2026, number: 1 } as const;
const CATALOG = ['ZZAT2', 'ZZC3', 'ZZX9'];
const goal: GeneratePlanDto = { targetGraduationTerm: { year: 2028, number: 3 }, creditsPerTerm: 18, coursesToTake: ['ZZC3'], coursesToAvoid: ['ZZAT2'] };
const planning: PlanningOutcome = { status: 'ok', rules: zzCurriculum({ programCode: 'APCS' }), transcript: [], currentTerm: CURRENT_TERM };

function generator(outcome: PlanningOutcome = planning) {
  const rules = { planningFor: async () => outcome } as unknown as RulesService;
  const catalog = { catalogCourses: async (codes: string[]) => new Map(codes.filter((c) => CATALOG.includes(c)).map((c) => [c, { nameVi: c, nameEn: null, credits: 4 }])) } as unknown as CurriculumService;
  return new PlanGeneratorService(rules, catalog, { now: () => TODAY } as Clock);
}

const failedRules = async (body: unknown) => {
  const { errors } = await validateStrict(GeneratePlanDto, body);
  return (errors ?? []).flatMap((error) => Object.keys(error.constraints ?? {}).map((rule) => `${error.property}:${rule}`));
};

describe('POST /plans/generate goal', () => {
  it('takes a planning goal, with null for an unset target, load or internship term, and an internship term left out', async () => {
    expect(await failedRules(goal)).toEqual([]);
    expect(await failedRules({ ...goal, targetGraduationTerm: null, creditsPerTerm: null, internshipTerm: null, coursesToTake: [], coursesToAvoid: [] })).toEqual([]);
    expect(await failedRules({ ...goal, internshipTerm: 'none' })).toEqual([]);
    expect(await failedRules({ ...goal, internshipTerm: { year: 2027, number: 3 } })).toEqual([]);
  });

  it.each([
    ['a lower-case course code', { coursesToTake: ['zz101'] }, 'coursesToTake:matches'],
    ['a course listed twice', { coursesToAvoid: ['ZZ202', 'ZZ202'] }, 'coursesToAvoid:arrayUnique'],
    ['a course both to take and to avoid', { coursesToTake: ['ZZ101', 'ZZ303'], coursesToAvoid: ['ZZ303'] }, 'coursesToAvoid:notInCoursesToTake'],
    ['a load of 0 credits', { creditsPerTerm: 0 }, 'creditsPerTerm:min'],
    ['an internship term that is neither a term nor "none"', { internshipTerm: 'soon' }, 'internshipTerm:isObject'],
    ['a field the goal does not have', { extra: true }, 'extra:whitelistValidation'],
  ])('refuses %s', async (_, change, failure) => {
    expect(await failedRules({ ...goal, ...change })).toContain(failure);
  });
});

describe('PlanGeneratorService', () => {
  it.each<[string, Partial<GeneratePlanDto>, string]>([
    ['a target before the current term', { targetGraduationTerm: { year: 2025, number: 3 } }, 'targetGraduationTerm'],
    ['a target more than 8 academic years ahead', { targetGraduationTerm: { year: 2035, number: 1 } }, 'targetGraduationTerm'],
    ['an internship term before the current term', { internshipTerm: { year: 2025, number: 3 } as TermDto }, 'internshipTerm'],
  ])('refuses %s, as onboarding does', async (_, change, field) => {
    await expect(generator().generate(USER_ID, { ...goal, ...change })).rejects.toMatchObject({
      status: 400,
      response: { code: 'validation_failed', fieldErrors: [{ field, rule: GOAL_TERM_WINDOW_RULE }] },
    });
  });

  it('plans a goal whose internship term is "none" instead of refusing it as a term outside the window', async () => {
    await expect(generator().generate(USER_ID, { ...goal, targetGraduationTerm: null, internshipTerm: 'none' })).resolves.toMatchObject({ programCode: 'APCS' });
  });

  it.each<[string, PlanningOutcome, string]>([
    ['onboarding is not finished', { status: 'onboarding_required' }, 'onboarding_required'],
    ['the cohort has no curriculum', { status: 'curriculum_not_found', programCode: 'APCS', cohortYear: 2030 }, 'curriculum_not_found'],
    ['the program is not APCS', { ...planning, rules: zzCurriculum() }, 'program_not_supported'],
  ])('answers 409 when %s', async (_, outcome, code) => {
    await expect(generator(outcome).generate(USER_ID, goal)).rejects.toMatchObject({ status: 409, response: { statusCode: 409, code } });
  });

  it('answers 400 unknown_course for a code the catalog does not have, on either list', async () => {
    await expect(generator().generate(USER_ID, { ...goal, coursesToTake: ['ZZC3', 'ZZQ1'], coursesToAvoid: ['ZZQ2'] })).rejects.toMatchObject({
      status: 400,
      response: { code: 'unknown_course', message: 'No course in the catalog has the code ZZQ1, ZZQ2' },
    });
  });

  it("plans the goal against the student's curriculum and transcript", async () => {
    const plan = await generator().generate(USER_ID, { ...goal, targetGraduationTerm: null });
    expect(plan).toMatchObject({ programCode: 'APCS', cohortYear: 2024, leftOut: [], goalNotMet: [] });
    expect(plan.terms.flatMap((t) => t.placements.map((p) => p.courseCode))).toContain('ZZC3');
    expect(plan.terms.flatMap((t) => t.placements.map((p) => p.courseCode))).not.toContain('ZZAT2');
  });
});
