import { describe, expect, it } from 'vitest';
import contract from '../../../backend/openapi.json';
import { GOAL_YEARS_AHEAD } from '../terms.js';
import { contractEnum, contractMaximum, contractMinimum, contractNullable, contractShape, nullableKeys, type Shape } from '../testing/contract.js';
import { CREDITS_COLUMN_INT32_MAX } from './answers.js';
import { NO_INTERNSHIP, OFFERED_COHORTS, type Onboarding } from './api.js';

const onboardingDto = contract.components.schemas.OnboardingDto;

const NULLABLE: Record<string, string[]> = {
  OnboardingDto: nullableKeys<Onboarding>({ cohort: true, creditsPerTerm: true, internshipTerm: true, program: true, targetGraduationTerm: true }),
};

describe('onboarding types against the contract (UC-01)', () => {
  it('has the fields of OnboardingDto, every one required: PUT replaces them all', () => {
    expect(contractShape('OnboardingDto')).toEqual({
      program: 'required',
      cohort: 'required',
      targetGraduationTerm: 'required',
      creditsPerTerm: 'required',
      internshipTerm: 'required',
      finished: 'required',
    } satisfies Shape<Onboarding>);
  });

  it('has the nullable fields of OnboardingDto: every answer, until the student gives it', () => {
    expect(contractNullable('OnboardingDto')).toEqual(NULLABLE.OnboardingDto);
  });

  it('offers the programs and cohorts the API accepts (B1 §6 item 1)', () => {
    expect(contractEnum('OnboardingDto', 'program').filter((program) => program !== null)).toEqual(Object.keys(OFFERED_COHORTS).sort());
    const offered = /Offered: (.+?)\. /.exec(onboardingDto.properties.cohort.description)?.[1];
    expect(offered).toBe(Object.entries(OFFERED_COHORTS).map(([program, cohorts]) => `${program} ${cohorts.join(', ')}`).join('; '));
  });

  it('asks credits per term as the API checks them: 1 or more, up to what the column stores', () => {
    expect(onboardingDto.properties.creditsPerTerm).toMatchObject({ minimum: 1 });
    expect(contractMinimum('OnboardingDto', 'creditsPerTerm')).toBe(1);
    expect(contractMaximum('OnboardingDto', 'creditsPerTerm')).toBe(CREDITS_COLUMN_INT32_MAX);
  });

  it('knows the "none planned" internship and the goal window', () => {
    expect(JSON.stringify(onboardingDto.properties.internshipTerm)).toContain(`"enum":["${NO_INTERNSHIP}"]`);
    expect(onboardingDto.properties.targetGraduationTerm.description).toContain(`up to ${GOAL_YEARS_AHEAD} academic years ahead`);
  });
});
