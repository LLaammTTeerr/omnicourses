import { describe, expect, it } from 'vitest';
import contract from '../../../backend/openapi.json';
import { GOAL_YEARS_AHEAD } from '../terms.js';
import { contractEnum, contractMaximum, contractMinimum } from '../testing/contract.js';
import { CREDITS_COLUMN_INT32_MAX, MIN_CREDITS_PER_TERM } from './answers.js';
import { NO_INTERNSHIP } from './api.js';

const onboardingDto = contract.components.schemas.OnboardingDto;

describe('onboarding answers against the contract (UC-01)', () => {
  it('takes the programs and cohorts to offer from GET /programs, not from a list fixed in the contract (B1 §6 item 1, #427)', () => {
    expect(contractEnum('OnboardingDto', 'program')).toEqual([]);
    for (const answer of ['program', 'cohort'] as const) expect(onboardingDto.properties[answer].description).toContain('offeredCohortYears of GET /programs');
  });

  it('asks credits per term as the API checks them: 1 or more, up to what the column stores', () => {
    expect(contractMinimum('OnboardingDto', 'creditsPerTerm')).toBe(MIN_CREDITS_PER_TERM);
    expect(contractMaximum('OnboardingDto', 'creditsPerTerm')).toBe(CREDITS_COLUMN_INT32_MAX);
  });

  it('knows the "none planned" internship and the goal window', () => {
    expect(JSON.stringify(onboardingDto.properties.internshipTerm)).toContain(`"enum":["${NO_INTERNSHIP}"]`);
    expect(onboardingDto.properties.targetGraduationTerm.description).toContain(`up to ${GOAL_YEARS_AHEAD} academic years ahead`);
  });
});
