import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { validateStrict } from '../common/api-requests.js';
import { Clock } from '../config/clock.js';
import { RulesService } from '../rules/rules.service.js';
import { User } from '../users/user.entity.js';
import { PLAN_ERROR_CODES } from './plan-errors.js';
import type { TermDto } from '../terms/term.dto.js';
import { GeneratePlanDto } from './plan-generator.dto.js';
import { GOAL_TERM_WINDOW_RULE, PlanGeneratorService } from './plan-generator.service.js';
import { PlansController } from './plans.controller.js';
import { PlansService } from './plans.service.js';

const user = { id: '00000000-0000-4000-8000-0000000000aa' } as User;
const TODAY = new Date('2026-12-07T05:00:00Z');
const goal: GeneratePlanDto = { targetGraduationTerm: { year: 2028, number: 3 }, creditsPerTerm: 18, coursesToTake: ['ZZ101'], coursesToAvoid: ['ZZ202'] };
const controller = new PlansController({} as PlansService, {} as RulesService, new PlanGeneratorService({ now: () => TODAY } as Clock));

const failedRules = async (body: unknown) => {
  const { errors } = await validateStrict(GeneratePlanDto, body);
  return (errors ?? []).flatMap((error) => Object.keys(error.constraints ?? {}).map((rule) => `${error.property}:${rule}`));
};

describe('POST /plans/generate contract', () => {
  it('takes a planning goal, with null for an unset target or load', async () => {
    expect(await failedRules(goal)).toEqual([]);
    expect(await failedRules({ ...goal, targetGraduationTerm: null, creditsPerTerm: null, coursesToTake: [], coursesToAvoid: [] })).toEqual([]);
  });

  it.each([
    ['a lower-case course code', { coursesToTake: ['zz101'] }, 'coursesToTake:matches'],
    ['a course listed twice', { coursesToAvoid: ['ZZ202', 'ZZ202'] }, 'coursesToAvoid:arrayUnique'],
    ['a course both to take and to avoid', { coursesToTake: ['ZZ101', 'ZZ303'], coursesToAvoid: ['ZZ303'] }, 'coursesToAvoid:notInCoursesToTake'],
    ['a load of 0 credits', { creditsPerTerm: 0 }, 'creditsPerTerm:min'],
    ['a field the goal does not have', { extra: true }, 'extra:whitelistValidation'],
  ])('refuses %s', async (_, change, failure) => {
    expect(await failedRules({ ...goal, ...change })).toContain(failure);
  });

  it.each(['PlacementReasonDto', 'LeftOutReasonDto'])('publishes %s as a code with nullable parameters, so a parameter can be added later without breaking a screen', (schema) => {
    const { components } = JSON.parse(readFileSync(join(__dirname, '..', '..', 'openapi.json'), 'utf8')) as { components: { schemas: Record<string, { type: string; required: string[] }> } };
    expect(components.schemas[schema]).toMatchObject({ type: 'object', required: expect.arrayContaining(['code', 'courseCode', 'term', 'requirementGroupId']) });
  });

  it.each<[string, TermDto]>([
    ['before the current term', { year: 2025, number: 3 }],
    ['more than 8 academic years ahead', { year: 2035, number: 1 }],
  ])('refuses a target %s, as onboarding does', async (_, targetGraduationTerm) => {
    await expect(controller.generate(user, { ...goal, targetGraduationTerm })).rejects.toMatchObject({
      status: 400,
      response: { code: 'validation_failed', fieldErrors: [{ field: 'targetGraduationTerm', rule: GOAL_TERM_WINDOW_RULE }] },
    });
  });

  it.each<[string, TermDto | null]>([
    ['the current term', { year: 2026, number: 1 }],
    ['no target', null],
  ])('answers 501 plan_generator_not_built for a valid goal with %s until the planner ships', async (_, targetGraduationTerm) => {
    await expect(controller.generate(user, { ...goal, targetGraduationTerm })).rejects.toMatchObject({ status: 501, response: { statusCode: 501, code: PLAN_ERROR_CODES.planGeneratorNotBuilt } });
  });
});
