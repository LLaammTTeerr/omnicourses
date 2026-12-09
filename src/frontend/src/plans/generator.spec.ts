import { describe, expect, it } from 'vitest';
import { HttpError } from '../api.js';
import { onboarding } from '../onboarding/testing/fixtures.js';
import type { GeneratedPlan, GeneratedTerm, PlanIssues } from './api.js';
import { classifyGeneration, generatedPlanBody, generatorDraft, termsAfterTarget } from './generator.js';
import { GENERATOR_MESSAGES } from './generator-messages.js';
import { CORE_GROUP, ELECTIVE_GROUP, course, report } from './testing/fixtures.js';

const TERM = { year: 2026, number: 3 } as const;
const AFTER = { year: 2027, number: 2 } as const;
const { en } = GENERATOR_MESSAGES;

describe('F6 generator calculations', () => {
  it('drops saved terms outside the generator window but keeps credits and a no-internship answer', () => {
    const now = new Date('2026-12-08T03:00:00Z');
    const past = { year: 2025, number: 3 } as const;
    expect(generatorDraft(onboarding({ targetGraduationTerm: past, internshipTerm: past }), now)).toEqual({ graduation: '', credits: '18', internship: '' });
    expect(generatorDraft(onboarding({ targetGraduationTerm: TERM }), now)).toEqual({ graduation: '2026-3', credits: '18', internship: 'none' });
  });

  it('counts term boundaries across academic years only when the estimate is later', () => {
    expect(termsAfterTarget(TERM, AFTER)).toBe(2);
    expect(termsAfterTarget(TERM, TERM)).toBe(0);
    expect(termsAfterTarget(AFTER, TERM)).toBe(0);
    expect(termsAfterTarget(null, AFTER)).toBe(0);
    expect(termsAfterTarget(TERM, null)).toBe(0);
  });

  it('strips placement reasons and keeps the ordered terms, courses and reserved credits when saving', () => {
    const slot = { kind: 'slot', courseCode: null, requirementGroupId: ELECTIVE_GROUP, credits: 6 } as const;
    const terms: GeneratedTerm[] = [
      { term: TERM, placements: [{ ...course('ZZ101'), reason: { code: 'compulsory', courseCode: null, requirementGroupId: CORE_GROUP, term: null } }] },
      { term: AFTER, placements: [{ ...slot, reason: { code: 'group_slot', courseCode: null, requirementGroupId: ELECTIVE_GROUP, term: null } }] },
    ];
    const { planId: _planId, ...check }: PlanIssues = report();
    const plan: GeneratedPlan = { programCode: 'APCS', cohortYear: 2024, terms, check, leftOut: [], goalNotMet: [], estimatedGraduationTerm: null };
    expect(generatedPlanBody(plan, 'Synthetic plan')).toEqual({
      name: 'Synthetic plan',
      programCode: 'APCS',
      cohortYear: 2024,
      terms: [{ term: TERM, placements: [course('ZZ101')] }, { term: AFTER, placements: [slot] }],
    });
    expect(plan.terms[0]!.placements[0]!.reason.code).toBe('compulsory');
  });
});

describe('F6 generation errors', () => {
  const httpError = (status: number, code: string, details: string[] = [], body?: Record<string, unknown>) =>
    new HttpError('/plans/generate', status, 'POST', details, code, body);

  it('maps structured errors, including nested fields, and falls back to unstructured field details', () => {
    const error = httpError(400, 'validation_failed', [], { fieldErrors: [
      { field: 'targetGraduationTerm.year', rule: 'inGoalTermWindow', message: 'Outside the window' },
      { field: 'internshipTerm', rule: 'isObject', message: 'Invalid internship term' },
      { field: 'coursesToAvoid', rule: 'notInCoursesToTake', message: 'Overlaps' },
      { field: 'extra', rule: 'whitelistValidation', message: 'Unexpected field' },
    ] });
    expect(classifyGeneration(error, en)).toEqual({
      kind: 'validation',
      fields: { graduation: [en.termWindow], internship: [en.invalidTerm.internship] },
      other: [en.overlappingCourses, en.invalid],
    });
    expect(classifyGeneration(httpError(400, 'validation_failed', ['creditsPerTerm: must be positive']), en)).toEqual({
      kind: 'validation', fields: { credits: [en.creditsProblems.whole] }, other: [],
    });
    expect(classifyGeneration(httpError(400, 'unknown_course', ['Bad code']), en)).toEqual({ kind: 'validation', fields: {}, other: [en.unknownCourse] });
  });

  it('uses the localized storage limit and only displays each error once', () => {
    const error = httpError(400, 'validation_failed', [], { fieldErrors: [
      { field: 'creditsPerTerm', rule: 'max', message: 'Credit number is too large' },
      { field: 'creditsPerTerm', rule: 'max', message: 'Another raw message' },
    ] });
    const { vi: vietnamese } = GENERATOR_MESSAGES;
    expect(classifyGeneration(error, vietnamese)).toEqual({
      kind: 'validation', fields: { credits: [vietnamese.creditsProblems.tooLarge] }, other: [],
    });
  });

  it.each(['onboarding_required', 'curriculum_not_found', 'program_not_supported'] as const)('shows the %s conflict', (code) => {
    expect(classifyGeneration(httpError(409, code), en)).toEqual({ kind: 'unavailable', code });
  });

  it('offers retry for throttling, server and network errors and stays quiet for cancellation and sign-out', () => {
    for (const error of [httpError(429, 'too_many_requests'), httpError(500, 'internal_error'), new TypeError(), new DOMException('', 'TimeoutError')]) {
      expect(classifyGeneration(error, en)).toEqual({ kind: 'retry' });
    }
    expect(classifyGeneration(httpError(401, 'unauthorized'), en)).toBeNull();
    expect(classifyGeneration(new DOMException('', 'AbortError'), en)).toBeNull();
  });
});
