import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { API_URL } from '../api.js';
import { contractEnum, contractMaxItems, contractMaxLength, contractNullable, contractShape, nullableKeys, type Shape } from '../testing/contract.js';
import { signedInPinia } from '../testing/signed-in.js';
import { PLAN_NAME_MAX_CODE_POINTS } from './actions.js';
import { MAX_PLAN_TERMS } from './board.js';
import {
  createPlan,
  deletePlan,
  duplicatePlan,
  fetchPlan,
  fetchPlanIssues,
  fetchPlans,
  generatePlan,
  GENERATOR_UNAVAILABLE_CODES,
  GOAL_NOT_MET_CODES,
  LEFT_OUT_REASON_CODES,
  MAX_GENERATOR_COURSES,
  PLACEMENT_REASON_CODES,
  previewPlanDrops,
  previewPlanIssues,
  PLACEMENT_KINDS,
  PLAN_ISSUE_CODES,
  PLAN_ISSUE_KINDS,
  renamePlan,
  savePlacements,
  TERM_KINDS,
  type BlockingRule,
  type CreatePlanBody,
  type CreditCaps,
  type DuplicatePlanBody,
  type GeneratePlanBody,
  type GeneratedPlacement,
  type GeneratedPlan,
  type GeneratedPlanCheck,
  type GeneratedTerm,
  type GoalNotMet,
  type LeftOut,
  type LeftOutReasonCode,
  type PlacementReasonCode,
  type PlanReason,
  type Placement,
  type Plan,
  type PlanBoardBody,
  type SavePlanBoardBody,
  type PlanCombinedMinimumCoverage,
  type PlanCoverage,
  type PlanCurriculum,
  type PlanDropPreview,
  type PlanDropReport,
  type PlanDropReports,
  type PlanGroupCoverage,
  type PlanIssue,
  type PlanIssues,
  type PlanList,
  type PlanListItem,
  type PlanPreview,
  type PlanTerm,
  type PlanTermLoad,
  type RenamePlanBody,
  type SavedPlan,
} from './api.js';
import { PLANNER_MESSAGES } from './messages.js';
import { course, PLAN_ID } from './testing/fixtures.js';
import { restoreMocksAfterCheckingCalls } from '../testing/fetch.js';

const summary = { id: 'required', name: 'required', curriculum: 'required', createdAt: 'required', updatedAt: 'required' } as const;

const reasonShape = { code: 'required', courseCode: 'required', term: 'required', requirementGroupId: 'required' } as const;
const reasonNullable = { courseCode: true, term: true, requirementGroupId: true } as const;

const NULLABLE: Record<string, string[]> = {
  PlanPreviewDto: nullableKeys<PlanPreview>({ firstTerm: true, lastTerm: true }),
  PlanPlacementDto: nullableKeys<Placement>({ courseCode: true, credits: true, requirementGroupId: true }),
  CreditCapsDto: nullableKeys<CreditCaps>({ min: true }),
  PlanTermLoadDto: nullableKeys<PlanTermLoad>({ caps: true, kind: true }),
  PlanIssueDto: nullableKeys<PlanIssue>({ afterCourseCode: true, combinedMinimumId: true, courseCode: true, credits: true, limit: true, position: true, requiredTerm: true, requirementGroupId: true, term: true }),
  PlanGroupCoverageDto: nullableKeys<PlanGroupCoverage>({ nameEn: true, remainingCredits: true, requiredCredits: true }),
  PlanCoverageDto: nullableKeys<PlanCoverage>({ totalRemaining: true, totalRequired: true }),
  PlanIssuesDto: nullableKeys<PlanIssues>({ trainingType: true }),
  GeneratePlanDto: nullableKeys<GeneratePlanBody>({ targetGraduationTerm: true, creditsPerTerm: true, internshipTerm: true }),
  GeneratedPlanDto: nullableKeys<GeneratedPlan>({ estimatedGraduationTerm: true }),
  GeneratedPlanIssuesDto: nullableKeys<GeneratedPlanCheck>({ trainingType: true }),
  GeneratedPlacementDto: nullableKeys<GeneratedPlacement>({ courseCode: true, requirementGroupId: true, credits: true }),
  PlacementReasonDto: nullableKeys<PlanReason<PlacementReasonCode>>(reasonNullable),
  LeftOutReasonDto: nullableKeys<PlanReason<LeftOutReasonCode>>(reasonNullable),
  LeftOutDto: nullableKeys<LeftOut>({ courseCode: true, requirementGroupId: true }),
  GoalNotMetDto: nullableKeys<GoalNotMet>({ term: true, limit: true, citation: true, suggestedCreditsPerTerm: true, internshipTerm: true }),
  BlockingRuleDto: nullableKeys<BlockingRule>({ courseCode: true, limit: true, requiredTerm: true, afterCourseCode: true }),
};

describe('plan types against the contract (F5, ADR 0014)', () => {
  it.each([
    ['PlanCurriculumDto', { id: 'required', code: 'required', programCode: 'required', cohortYear: 'required' } satisfies Shape<PlanCurriculum>],
    ['PlanListItemDto', { ...summary, preview: 'required' } satisfies Shape<PlanListItem>],
    ['PlanPreviewDto', { termCount: 'required', courseCount: 'required', slotCount: 'required', firstTerm: 'required', lastTerm: 'required' } satisfies Shape<PlanPreview>],
    ['PlanDto', { ...summary, terms: 'required' } satisfies Shape<Plan>],
    ['SavedPlanDto', { ...summary, terms: 'required', check: 'required' } satisfies Shape<SavedPlan>],
    ['PlanListDto', { plans: 'required' } satisfies Shape<PlanList>],
    ['PlanTermDto', { term: 'required', placements: 'required' } satisfies Shape<PlanTerm>],
    ['PlanPlacementDto', { kind: 'required', courseCode: 'optional', requirementGroupId: 'optional', credits: 'optional' } satisfies Shape<Placement>],
    ['CreatePlanDto', { name: 'required', programCode: 'required', cohortYear: 'required', terms: 'optional' } satisfies Shape<CreatePlanBody>],
    ['RenamePlanDto', { name: 'required' } satisfies Shape<RenamePlanBody>],
    ['DuplicatePlanDto', { name: 'optional' } satisfies Shape<DuplicatePlanBody>],
    ['PlanBoardDto', { terms: 'required' } satisfies Shape<PlanBoardBody>],
    ['SavePlanBoardDto', { terms: 'required', expectedUpdatedAt: 'optional' } satisfies Shape<SavePlanBoardBody>],
    ['PlanDropPreviewDto', { terms: 'required', placement: 'required', targets: 'required' } satisfies Shape<PlanDropPreview>],
    ['PlanDropReportDto', { term: 'required', issues: 'required' } satisfies Shape<PlanDropReport>],
    ['PlanDropReportsDto', { reports: 'required' } satisfies Shape<PlanDropReports>],
    ['CreditCapsDto', { min: 'required', max: 'required' } satisfies Shape<CreditCaps>],
    ['PlanTermLoadDto', { term: 'required', kind: 'required', credits: 'required', caps: 'required' } satisfies Shape<PlanTermLoad>],
    [
      'PlanIssueDto',
      {
        code: 'required',
        kind: 'required',
        term: 'required',
        position: 'required',
        courseCode: 'required',
        requirementGroupId: 'required',
        combinedMinimumId: 'required',
        missingCourseCodes: 'required',
        missingOptions: 'optional',
        offeredTermNumbers: 'required',
        credits: 'required',
        limit: 'required',
        requiredTerm: 'required',
        afterCourseCode: 'required',
        citation: 'required',
        message: 'required',
      } satisfies Shape<PlanIssue>,
    ],
    [
      'PlanGroupCoverageDto',
      { id: 'required', name: 'required', nameEn: 'required', kind: 'required', requiredCredits: 'required', credits: 'required', remainingCredits: 'required', missingOptions: 'optional', met: 'required' } satisfies Shape<PlanGroupCoverage>,
    ],
    [
      'PlanCombinedMinimumCoverageDto',
      { id: 'required', name: 'required', creditsMin: 'required', credits: 'required', remainingCredits: 'required', met: 'required' } satisfies Shape<PlanCombinedMinimumCoverage>,
    ],
    [
      'PlanCoverageDto',
      { groups: 'required', combinedMinimums: 'required', totalRequired: 'required', totalCredits: 'required', totalRemaining: 'required', graduation: 'required' } satisfies Shape<PlanCoverage>,
    ],
    ['PlanIssuesDto', { planId: 'required', trainingType: 'required', terms: 'required', issues: 'required', coverage: 'required' } satisfies Shape<PlanIssues>],
  ])('has the fields of %s', (schema, shape) => {
    expect(contractShape(schema)).toEqual(shape);
    expect(contractNullable(schema)).toEqual(NULLABLE[schema] ?? []);
  });

  it('has the issue codes, kinds, placement kinds, term kinds and max term cap of the contract', () => {
    expect([...PLAN_ISSUE_CODES].sort()).toEqual(contractEnum('PlanIssueDto', 'code'));
    expect([...PLAN_ISSUE_KINDS].sort()).toEqual(contractEnum('PlanIssueDto', 'kind'));
    expect([...PLACEMENT_KINDS].sort()).toEqual(contractEnum('PlanPlacementDto', 'kind'));
    expect([...TERM_KINDS, null].sort()).toEqual(contractEnum('PlanTermLoadDto', 'kind'));
    expect(contractEnum('PlanCoverageDto', 'graduation')).toEqual(['done', 'not_yet']);
    expect(MAX_PLAN_TERMS).toBe(contractMaxItems('PlanBoardDto', 'terms'));
    expect(MAX_PLAN_TERMS).toBe(contractMaxItems('CreatePlanDto', 'terms'));
  });

  it.each(['CreatePlanDto', 'RenamePlanDto', 'DuplicatePlanDto'])('limits the plan name as %s does', (schema) => {
    expect(PLAN_NAME_MAX_CODE_POINTS).toBe(contractMaxLength(schema, 'name'));
  });

  it('words a term row by its week 1, marking an estimate, in both languages (#426)', () => {
    const dated = { day: '2026-05-18', estimated: false };
    const estimate = { day: '2027-09-27', estimated: true };
    expect([dated, estimate].map(PLANNER_MESSAGES.vi.termWeekOne)).toEqual(['Tuần 1: 18/05/2026', 'Tuần 1: khoảng 27/09/2027']);
    expect([dated, estimate].map(PLANNER_MESSAGES.en.termWeekOne)).toEqual(['Week 1: 18 May 2026', 'Week 1: about 27 Sep 2027']);
  });

  it('words the change a drag preview would make to the violations, in both languages', () => {
    expect([0, 1, 2, -1, -3].map(PLANNER_MESSAGES.vi.previewDelta)).toEqual(['số vi phạm không đổi', 'thêm 1 vi phạm', 'thêm 2 vi phạm', 'bớt 1 vi phạm', 'bớt 3 vi phạm']);
    expect([0, 1, 2, -1, -3].map(PLANNER_MESSAGES.en.previewDelta)).toEqual([
      'same number of violations',
      '1 more violation',
      '2 more violations',
      '1 fewer violation',
      '3 fewer violations',
    ]);
  });

  it('words every issue code of the contract in both languages', () => {
    for (const lang of ['vi', 'en'] as const) expect(Object.keys(PLANNER_MESSAGES[lang].issue).sort()).toEqual(contractEnum('PlanIssueDto', 'code'));
    for (const lang of ['vi', 'en'] as const) expect(Object.keys(PLANNER_MESSAGES[lang].issueTitle).sort()).toEqual(contractEnum('PlanIssueDto', 'code'));
  });
});

describe('plan generator contract (F6)', () => {
  it.each([
    ['GeneratePlanDto', { targetGraduationTerm: 'required', creditsPerTerm: 'required', internshipTerm: 'optional', coursesToTake: 'required', coursesToAvoid: 'required' } satisfies Shape<GeneratePlanBody>],
    ['GeneratedPlanDto', { programCode: 'required', cohortYear: 'required', terms: 'required', emptyTerms: 'required', check: 'required', leftOut: 'required', estimatedGraduationTerm: 'required', goalNotMet: 'required' } satisfies Shape<GeneratedPlan>],
    ['GeneratedPlanIssuesDto', { trainingType: 'required', terms: 'required', issues: 'required', coverage: 'required' } satisfies Shape<GeneratedPlanCheck>],
    ['GeneratedPlanTermDto', { term: 'required', placements: 'required' } satisfies Shape<GeneratedTerm>],
    ['GeneratedPlacementDto', { kind: 'required', courseCode: 'optional', requirementGroupId: 'optional', credits: 'optional', reason: 'required' } satisfies Shape<GeneratedPlacement>],
    ['PlacementReasonDto', reasonShape satisfies Shape<PlanReason<PlacementReasonCode>>],
    ['LeftOutReasonDto', reasonShape satisfies Shape<PlanReason<LeftOutReasonCode>>],
    ['LeftOutDto', { courseCode: 'required', requirementGroupId: 'required', reason: 'required' } satisfies Shape<LeftOut>],
    ['GoalNotMetDto', { code: 'required', term: 'required', limit: 'required', citation: 'required', courseCodes: 'required', suggestedCreditsPerTerm: 'required', blockingRules: 'required', internshipTerm: 'required' } satisfies Shape<GoalNotMet>],
    ['BlockingRuleDto', { code: 'required', courseCode: 'required', missingCourseCodes: 'required', offeredTermNumbers: 'required', limit: 'required', requiredTerm: 'required', afterCourseCode: 'required', citation: 'required' } satisfies Shape<BlockingRule>],
  ])('has the fields of %s', (schema, fields) => {
    expect(contractShape(schema)).toEqual(fields);
    expect(contractNullable(schema)).toEqual(NULLABLE[schema] ?? []);
  });

  it('matches the generator enums and course list limits', () => {
    expect([...PLACEMENT_REASON_CODES].sort()).toEqual(contractEnum('PlacementReasonDto', 'code'));
    expect([...LEFT_OUT_REASON_CODES].sort()).toEqual(contractEnum('LeftOutReasonDto', 'code'));
    expect([...GOAL_NOT_MET_CODES].sort()).toEqual(contractEnum('GoalNotMetDto', 'code'));
    expect([...GENERATOR_UNAVAILABLE_CODES].sort()).toEqual(contractEnum('PlanGeneratorUnavailableDto', 'code'));
    expect(MAX_GENERATOR_COURSES).toBe(contractMaxItems('GeneratePlanDto', 'coursesToTake'));
    expect(MAX_GENERATOR_COURSES).toBe(contractMaxItems('GeneratePlanDto', 'coursesToAvoid'));
  });
});

describe('plan requests', () => {
  beforeEach(() => signedInPinia());
  afterEach(() => restoreMocksAfterCheckingCalls());

  it('sends each call to its route with the token and the body', async () => {
    const fetch = vi.spyOn(globalThis, 'fetch').mockImplementation(async (_url, init) => (init?.method === 'DELETE' ? new Response(null, { status: 204 }) : Response.json({})));
    const terms = [{ term: { year: 2026, number: 1 as const }, placements: [course('ZZ101')] }];
    await fetchPlans();
    await createPlan({ name: 'A', programCode: 'APCS', cohortYear: 2024 });
    const goal = { targetGraduationTerm: null, creditsPerTerm: 18, coursesToTake: [], coursesToAvoid: [] };
    await generatePlan(goal);
    await fetchPlan(PLAN_ID);
    await renamePlan(PLAN_ID, 'B');
    await duplicatePlan(PLAN_ID, 'C');
    await expect(deletePlan(PLAN_ID)).resolves.toBeUndefined();
    await savePlacements(PLAN_ID, terms, '2026-10-01T00:00:00.000Z');
    await fetchPlanIssues(PLAN_ID);
    await previewPlanIssues(PLAN_ID, terms);
    const drops: PlanDropPreview = { terms: [], placement: course('ZZ101'), targets: [{ year: 2026, number: 1 }] };
    await previewPlanDrops(PLAN_ID, drops);
    const calls = fetch.mock.calls.map(([url, init]) => [init?.method, String(url).slice(API_URL.length), init?.body === undefined ? undefined : JSON.parse(String(init.body))]);
    expect(calls).toEqual([
      ['GET', '/plans', undefined],
      ['POST', '/plans', { name: 'A', programCode: 'APCS', cohortYear: 2024 }],
      ['POST', '/plans/generate', goal],
      ['GET', `/plans/${PLAN_ID}`, undefined],
      ['PATCH', `/plans/${PLAN_ID}`, { name: 'B' }],
      ['POST', `/plans/${PLAN_ID}/duplicate`, { name: 'C' }],
      ['DELETE', `/plans/${PLAN_ID}`, undefined],
      ['PUT', `/plans/${PLAN_ID}/placements`, { terms, expectedUpdatedAt: '2026-10-01T00:00:00.000Z' }],
      ['GET', `/plans/${PLAN_ID}/issues`, undefined],
      ['POST', `/plans/${PLAN_ID}/issues`, { terms }],
      ['POST', `/plans/${PLAN_ID}/issues/drops`, drops],
    ]);
    for (const [, init] of fetch.mock.calls) expect(init).toMatchObject({ headers: { Authorization: 'Bearer zz-token' } });
  });

  it('lets a drag preview be cancelled with its signal', async () => {
    const fetch = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => Response.json({}));
    const controller = new AbortController();
    await previewPlanIssues(PLAN_ID, [], controller.signal);
    const signal = fetch.mock.calls[0]![1]!.signal!;
    expect(signal.aborted).toBe(false);
    controller.abort();
    expect(signal.aborted).toBe(true);
  });

  it('escapes the id in the path', async () => {
    const fetch = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => Response.json({}));
    await fetchPlan('a/b');
    expect(String(fetch.mock.calls[0]![0])).toBe(`${API_URL}/plans/a%2Fb`);
  });
});
