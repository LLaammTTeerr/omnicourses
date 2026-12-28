import { flushPromises } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { effectScope, type EffectScope } from 'vue';
import { HttpError } from '../api.js';
import { onboarding } from '../onboarding/testing/fixtures.js';
import { hung, mockApi, restoreMocksAfterCheckingCalls, status } from '../testing/fetch.js';
import { reloadedPinia, signedInPinia } from '../testing/signed-in.js';
import type { GeneratedPlan, GeneratedTerm, PlanIssues } from './api.js';
import { classifyGeneration, generatedPlanBody, generatorDraft, termsAfterTarget, useGenerator } from './generator.js';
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

  it('strips placement reasons and keeps the ordered terms, courses and reserved credits when saving, leaving the empty terms out', () => {
    const slot = { kind: 'slot', courseCode: null, requirementGroupId: ELECTIVE_GROUP, credits: 6 } as const;
    const terms: GeneratedTerm[] = [
      { term: TERM, placements: [{ ...course('ZZ101'), reason: { code: 'compulsory', courseCode: null, requirementGroupId: CORE_GROUP, term: null } }] },
      { term: AFTER, placements: [{ ...slot, reason: { code: 'group_slot', courseCode: null, requirementGroupId: ELECTIVE_GROUP, term: null } }] },
    ];
    const { planId: _planId, ...check }: PlanIssues = report();
    const plan: GeneratedPlan = { programCode: 'APCS', cohortYear: 2024, terms, check, leftOut: [], goalNotMet: [], estimatedGraduationTerm: null, emptyTerms: [{ year: 2027, number: 1 }] };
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

  it('skips a structured error that names no field, and still says the request was invalid', () => {
    const error = httpError(400, 'validation_failed', [], { fieldErrors: [null, { rule: 'isObject', message: 'No field' }] });
    expect(classifyGeneration(error, en)).toEqual({ kind: 'validation', fields: {}, other: [en.invalid] });
  });

  it('says the request was invalid when the API names no field at all', () => {
    expect(classifyGeneration(httpError(400, 'validation_failed'), en)).toEqual({ kind: 'validation', fields: {}, other: [en.invalid] });
  });

  it('keeps an unstructured message about no goal field beside the field messages', () => {
    const error = httpError(400, 'validation_failed', ['creditsPerTerm: must be positive', 'name: must be shorter']);
    expect(classifyGeneration(error, en)).toEqual({ kind: 'validation', fields: { credits: [en.creditsProblems.whole] }, other: [en.invalid] });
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

  it('offers retry for a server error that carries a conflict code, and for a conflict of another kind', () => {
    expect(classifyGeneration(httpError(500, 'onboarding_required'), en)).toEqual({ kind: 'retry' });
    expect(classifyGeneration(httpError(409, 'plan_name_taken'), en)).toEqual({ kind: 'retry' });
  });

  it('offers retry for throttling, server and network errors and stays quiet for cancellation and sign-out', () => {
    for (const error of [httpError(429, 'too_many_requests'), httpError(500, 'internal_error'), new TypeError(), new DOMException('', 'TimeoutError')]) {
      expect(classifyGeneration(error, en)).toEqual({ kind: 'retry' });
    }
    expect(classifyGeneration(httpError(401, 'unauthorized'), en)).toBeNull();
    expect(classifyGeneration(new DOMException('', 'AbortError'), en)).toBeNull();
  });
});

describe('useGenerator', () => {
  const GENERATE = 'POST /plans/generate';
  const { planId: _planId, ...check } = report();
  const PLAN: GeneratedPlan = { programCode: 'APCS', cohortYear: 2024, terms: [], check, leftOut: [], goalNotMet: [], estimatedGraduationTerm: null, emptyTerms: [] };
  let scope: EffectScope;

  beforeEach(() => {
    signedInPinia();
    scope = effectScope();
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    scope.stop();
    restoreMocksAfterCheckingCalls();
  });

  function deferred() {
    const sent: { signal: AbortSignal; answer: (response: Response) => void }[] = [];
    const respond = (init: RequestInit) => new Promise<Response>((answer) => sent.push({ signal: init.signal!, answer }));
    return { sent, respond };
  }

  async function generator(answer: (init: RequestInit) => Response | Promise<Response>) {
    mockApi({ 'GET /users/me/onboarding': onboarding(), [GENERATE]: answer });
    const g = scope.run(() => useGenerator(() => en))!;
    await flushPromises();
    return g;
  }

  it('fills the goal from the answers the API knows, not from the copy a reload starts from', async () => {
    await reloadedPinia(onboarding({ creditsPerTerm: 18 }));
    mockApi({ 'GET /users/me/onboarding': onboarding({ creditsPerTerm: 12 }) });
    const g = scope.run(() => useGenerator(() => en))!;
    await flushPromises();
    expect(g.draft.credits).toBe('12');
  });

  it('sends one request while a plan is being generated', async () => {
    const { sent, respond } = deferred();
    const g = await generator(respond);
    void g.submit();
    void g.submit();
    await flushPromises();
    expect(sent).toHaveLength(1);
  });

  it('shows no plan from a request the student cancelled', async () => {
    const { sent, respond } = deferred();
    const g = await generator(respond);
    const first = g.submit();
    await flushPromises();
    g.cancel();
    sent[0]!.answer(Response.json(PLAN));
    await first;
    expect(g.preview.value).toBeNull();
  });

  it('keeps planning a new request when a cancelled one answers', async () => {
    const { sent, respond } = deferred();
    const g = await generator(respond);
    const first = g.submit();
    await flushPromises();
    g.cancel();
    void g.submit();
    await flushPromises();
    sent[0]!.answer(Response.json(PLAN));
    await first;
    expect(g.planning.value).toBe(true);
  });

  it('settles quietly when the student was signed out', async () => {
    const g = await generator(status(401));
    await expect(g.submit()).resolves.toBeUndefined();
    expect(g.failure.value).toBeNull();
  });

  it('cancels the request in flight when the screen goes away', async () => {
    const signals: AbortSignal[] = [];
    const g = await generator((init) => {
      signals.push(init.signal!);
      return hung(init);
    });
    void g.submit();
    await flushPromises();
    scope.stop();
    expect(signals[0]?.aborted).toBe(true);
  });
});
