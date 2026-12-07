import { describe, expect, it } from 'vitest';
import { validateStrict } from '../common/api-requests.js';
import { User } from '../users/user.entity.js';
import { RulesService } from '../rules/rules.service.js';
import { PLAN_ERROR_CODES } from './plan-errors.js';
import { GeneratePlanDto, LEFT_OUT_REASON_CODES, PLACEMENT_REASON_CODES, PLAN_REASON_CODES } from './plan-generator.dto.js';
import { PlanGeneratorService } from './plan-generator.service.js';
import { PlansController } from './plans.controller.js';
import { PlansService } from './plans.service.js';

const user = { id: '00000000-0000-4000-8000-0000000000aa' } as User;
const goal: GeneratePlanDto = { targetGraduationTerm: { year: 2028, number: 3 }, creditsPerTerm: 18, coursesToTake: ['ZZ101'], coursesToAvoid: ['ZZ202'] };
const controller = new PlansController({} as PlansService, {} as RulesService, new PlanGeneratorService());

const failedFields = async (body: unknown) => {
  const { errors } = await validateStrict(GeneratePlanDto, body);
  return (errors ?? []).map((error) => error.property);
};

describe('POST /plans/generate contract', () => {
  it('takes a planning goal, with null for an unset target or load', async () => {
    expect(await failedFields(goal)).toEqual([]);
    expect(await failedFields({ ...goal, targetGraduationTerm: null, creditsPerTerm: null, coursesToTake: [], coursesToAvoid: [] })).toEqual([]);
  });

  it.each([
    ['a lower-case course code', { coursesToTake: ['zz101'] }, 'coursesToTake'],
    ['a course listed twice', { coursesToAvoid: ['ZZ202', 'ZZ202'] }, 'coursesToAvoid'],
    ['a load of 0 credits', { creditsPerTerm: 0 }, 'creditsPerTerm'],
    ['a target that is not a term', { targetGraduationTerm: { year: 2028, number: 4 } }, 'targetGraduationTerm'],
    ['a field the goal does not have', { internshipTerm: null }, 'internshipTerm'],
  ])('refuses %s', async (_, change, field) => {
    expect(await failedFields({ ...goal, ...change })).toContain(field);
  });

  it('names every reason in one list, split into placed and left out, with the internship left out until its rule is decided', () => {
    expect(PLAN_REASON_CODES).toEqual([...PLACEMENT_REASON_CODES, ...LEFT_OUT_REASON_CODES]);
    expect(new Set(PLAN_REASON_CODES).size).toBe(PLAN_REASON_CODES.length);
    expect(LEFT_OUT_REASON_CODES).toContain('internship_rule_not_decided');
  });

  it('answers 501 plan_generator_not_built until the planner ships', async () => {
    const answer = controller.generate(user, goal);
    await expect(answer).rejects.toMatchObject({ status: 501, response: { statusCode: 501, code: PLAN_ERROR_CODES.planGeneratorNotBuilt } });
  });
});
