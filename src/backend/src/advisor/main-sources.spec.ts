import { describe, expect, it } from 'vitest';
import { FakeLlmService } from '../ai/testing/fake-llm.service.js';
import type { CurriculumRules } from '../curriculum/curriculum-rules.js';
import type { GuidesService } from '../guides/guides.service.js';
import type { PlansService } from '../plans/plans.service.js';
import type { PlanningOutcome, RulesService } from '../rules/rules.service.js';
import { degreeAudit } from '../rules/audit.js';
import { checkPlan } from '../rules/plan-issues.js';
import { graded, term, zzCurriculum } from '../rules/testing/fixtures.js';
import type { BoardTerm, PlanIssueKind } from '../rules/types.js';
import type { Term } from '../terms/term.js';
import type { TranscriptEntry } from '../transcript/transcript-entry.js';
import { AuditSource, PlanIssuesSource } from './advisor-sources.js';
import { advisorTools, type ToolDeps, TurnEvidence } from './advisor-tools.js';
import { auditFacts, factLines, planCountFacts, planFacts, renderFact } from './engine-facts.js';
import { auditSummary, DegreeAuditSource, PlanCheckSource, PublishedGuideSource } from './main-sources.js';
import { advisorFor, ask, FixedAuditSource, FixedPlanIssuesSource, reply, summary, TEST_USER_ID } from './testing/advisor-test-kit.js';

const SYNTHETIC_AUDIT = {
  graduation: {
    status: 'not_yet',
    met: [],
    unmet: [{ id: 'g1', kind: 'group', subjectId: null, description: 'Core: CSC10002', citation: 'x', status: 'not_met' }],
    notChecked: [{ id: 'g2', kind: 'language', subjectId: null, description: 'Language standard', citation: 'x', status: 'not_checked' }],
  },
  credits: { towardTotal: 7, inProgressTowardTotal: 4, totalRequired: 138, remaining: 131 },
  gpa: { accumulatedAverage: 6.5, gradedCredits: 7 },
};
const issue = (message: string, kind: PlanIssueKind = 'flag', at: Term | null = term(2025, 1)) => ({
  code: 'not_in_curriculum',
  kind,
  term: at,
  courseCode: 'ZZ001',
  requirementGroupId: null,
  combinedMinimumId: null,
  message,
  citation: 'QĐ 1175/QĐ-KHTN Điều 7',
});
const report = (...issues: ReturnType<typeof issue>[]) => ({ issues, coverage: { groups: [], combinedMinimums: [] } });
const listed = (message: string, plans: number[]) => ({ ...issue(message), requirementName: null, plans });
const counts = (violation: number, flag: number, unknown: number) => ({ violation, flag, unknown });
const checkedPlan = (number: number, planId: string, c = counts(0, 1, 0), requirementsShort = 0) => ({ number, planId, counts: c, requirementsShort, nextPlanned: null });

const NEXT_TERM_LOAD = { term: term(2026, 2), min: 9, max: 22, minimumCitation: 'CV 1856/KHTN-ĐT, QĐ 3087/QĐ-KHTN Điều 7.6.a', maximumCitation: 'QĐ 1175/QĐ-KHTN Điều 7.2' };
const rulesAnswering = (outcome: PlanningOutcome) => ({ planningFor: async () => outcome }) as unknown as RulesService;

describe('DegreeAuditSource', () => {
  const TYPED_NAME = 'Synthetic course name the student typed';
  const typedName = (entry: TranscriptEntry): TranscriptEntry => ({ ...entry, courseName: TYPED_NAME });
  const transcript = [typedName(graded('ZZA1', 4, 8)), typedName(graded('ZZQ1', 3, 7))];
  const audit = degreeAudit(zzCurriculum(), transcript);
  const available = (overrides: Partial<CurriculumRules> = {}) =>
    new DegreeAuditSource(rulesAnswering({ status: 'ok', rules: zzCurriculum(overrides), transcript, currentTerm: term(2026, 1) })).auditFor(TEST_USER_ID);

  it('sends course codes and no course name typed on the transcript, as the consent text promises (ADR 0003)', async () => {
    expect(JSON.stringify(audit)).toContain(TYPED_NAME);
    const sent = JSON.stringify(await available());
    expect(sent).not.toContain(TYPED_NAME);
    expect(sent).toContain('ZZQ1');
  });

  it('keeps every fact the advisor shows from the audit', async () => {
    const { groups } = auditSummary(audit);
    expect(auditFacts(null, await available())).toEqual([...auditFacts(null, { engine: 'available', result: { ...audit, groups } }), expect.objectContaining({ id: 'audit:next_term_load' })]);
  });

  it('says which courses and credits each unmet condition still needs', async () => {
    expect(factLines(auditFacts(null, await available())[0]!.fact, 'en').filter((line) => line.startsWith('• '))).toEqual([
      '• Requirement group "Group a-bb" (still needs ZZA2)',
      '• Requirement group "Group a-tc" (4 credits to go)',
      '• Requirement group "Group b" (4 credits to go)',
      '• Requirement group "Group non" (still needs ZZN1, ZZPE1)',
      '• Requirement group "Group tn" (10 credits to go)',
      '• "B + C": at least 12 credits across its groups (12 credits to go)',
      '• At least 38 credits toward the cohort total',
    ]);
  });

  it('passes the summary of the audit on, and names why there is none', async () => {
    expect(await available()).toEqual({ engine: 'available', result: { ...auditSummary(audit), nextTermLoad: NEXT_TERM_LOAD } });
    expect(await new DegreeAuditSource(rulesAnswering({ status: 'onboarding_required' })).auditFor(TEST_USER_ID)).toEqual({ engine: 'unavailable', reason: 'onboarding_required' });
    expect(await new DegreeAuditSource(rulesAnswering({ status: 'curriculum_not_found', programCode: 'ZZ', cohortYear: 2099 })).auditFor(TEST_USER_ID)).toEqual({
      engine: 'unavailable',
      reason: 'curriculum_not_found',
    });
  });

  it('gives the credit range of the term after the current one, and none for a curriculum with no training type recorded (ADR 0012, #749)', async () => {
    expect(await available()).toMatchObject({ engine: 'available', result: { nextTermLoad: NEXT_TERM_LOAD } });
    expect(await available({ trainingType: null })).toMatchObject({ engine: 'available', result: { nextTermLoad: null } });
  });
});

const checking = (issuesFor: (plan: { id: string }, userId: string | null) => Promise<unknown>) => ({ issuesFor, currentTerm: () => term(2025, 1) }) as unknown as RulesService;

describe('PlanCheckSource', () => {
  it("checks every plan of the student and lists all their issues, without plan names", async () => {
    const checked: string[] = [];
    const plans = {
      list: async (userId: string) => (userId === TEST_USER_ID ? [{ id: 'p1', name: 'Synthetic plan A' }, { id: 'p2', name: 'Synthetic plan B' }] : []),
      get: async (_userId: string, id: string) => ({ id, curriculum: { id: 'c1' }, terms: [] }),
    } as unknown as PlansService;
    const rules = checking(async (plan, userId) => {
      checked.push(`${plan.id}:${userId}`);
      return report(issue(`issue of ${plan.id}`));
    });
    const result = await new PlanCheckSource(plans, rules).issuesFor(TEST_USER_ID);
    expect(checked).toEqual([`p1:${TEST_USER_ID}`, `p2:${TEST_USER_ID}`]);
    expect(result).toEqual({
      engine: 'available',
      result: { plans: [checkedPlan(1, 'p1'), checkedPlan(2, 'p2')], issues: [listed('issue of p1', [1]), listed('issue of p2', [2])] },
    });
    expect(JSON.stringify(result)).not.toContain('Synthetic plan');
  });

  it('gives an issue once, numbered with every plan that has it, when a plan and its What-if copy both have it', async () => {
    const plans = {
      list: async () => [{ id: 'p1' }, { id: 'p1-copy' }],
      get: async (_userId: string, id: string) => ({ id, terms: [] }),
    } as unknown as PlansService;
    const rules = checking(async () => report(issue('Same synthetic issue.')));
    expect(await new PlanCheckSource(plans, rules).issuesFor(TEST_USER_ID)).toMatchObject({
      engine: 'available',
      result: { issues: [listed('Same synthetic issue.', [1, 2])] },
    });
  });

  const placedIn = (at: Term) => ({ term: at, placements: [{ kind: 'course' as const, courseCode: 'ZZA1', requirementGroupId: null, credits: null }] });
  const checkedSource = (boards: Record<string, BoardTerm[]>, transcript: TranscriptEntry[]) => {
    const plans = { list: async () => Object.keys(boards).map((id) => ({ id })), get: async (_userId: string, id: string) => ({ id, terms: boards[id] }) } as unknown as PlansService;
    const issuesFor = async ({ id }: { id: string }) =>
      checkPlan({ planId: id, rules: zzCurriculum(), transcript, terms: boards[id]!, catalogCredits: new Map(), currentTerm: term(2025, 1) });
    return new PlanCheckSource(plans, checking(issuesFor));
  };

  it('gives the first term each plan fills after the current one, with its courses, its open slots and the credits of the check', async () => {
    const openSlot = { kind: 'slot' as const, courseCode: null, requirementGroupId: null, credits: 3 };
    const next = { ...placedIn(term(2026, 1)), placements: [...placedIn(term(2026, 1)).placements, openSlot] };
    const later = { ...placedIn(term(2026, 2)), placements: [openSlot] };
    const source = checkedSource({ current: [placedIn(term(2025, 1))], ahead: [placedIn(term(2025, 1)), next, later] }, []);
    expect(await source.issuesFor(TEST_USER_ID)).toMatchObject({
      result: { plans: [{ nextPlanned: null }, { nextPlanned: { term: term(2026, 1), courseCodes: ['ZZA1'], slots: 1, credits: 7 } }] },
    });
  });

  it('names the fact of the next courses to the model, and not the courses', async () => {
    const source = checkedSource({ p1: [placedIn(term(2025, 2))] }, []);
    const deps = { planIssues: source, audits: new FixedAuditSource() } as unknown as ToolDeps;
    const evidence = new TurnEvidence();
    const tool = advisorTools(deps, TEST_USER_ID, true, evidence, async () => true).find((t) => t.name === 'get_my_plan_issues')!;
    const read = (await tool.handler({})) as { factIds: string[]; issues: { result: object } };
    expect(read.factIds).toContain('plan:next_term:1');
    expect(tool.description).toContain('"plan:next_term:<plan number>"');
    expect(Object.keys(read.issues.result)).toEqual(['issues']);
    expect(renderFact(evidence.facts.get('plan:next_term:1')!, 'en')).toBe('Your saved plan: term 2 of 2025–2026 holds ZZA1 (4 credits).');
  });

  it.each([
    ['already_passed', [graded('ZZA1', 4, 8)], [placedIn(term(2025, 2))], [placedIn(term(2027, 1))]],
    ['placed_twice', [], [placedIn(term(2025, 1)), placedIn(term(2025, 2))], [placedIn(term(2025, 1)), placedIn(term(2027, 1))]],
  ])('keeps the %s issue of two plans apart when Vietnamese names their different terms', async (code, transcript, first, second) => {
    const facts = planFacts(await checkedSource({ p1: first, p2: second }, transcript).issuesFor(TEST_USER_ID)).flatMap(({ fact }) =>
      fact.kind === 'plan_issue' && fact.issue.code === code ? [{ text: renderFact(fact, 'vi'), plans: fact.plans.map((p) => p.number) }] : [],
    );
    expect(facts).toEqual([
      { text: expect.stringContaining('học kỳ 2 năm học 2025–2026'), plans: [1] },
      { text: expect.stringContaining('học kỳ 1 năm học 2027–2028'), plans: [2] },
    ]);
  });

  it('keeps apart two plans’ shortfalls that differ only in the credits Vietnamese states', async () => {
    const short = (credits: number) => ({ ...issue('Requirement short.', 'violation', null), code: 'requirement_not_covered', missingCourseCodes: ['ZZA2'], credits, limit: 12 });
    const plans = { list: async () => [{ id: 'p1' }, { id: 'p2' }], get: async (_userId: string, id: string) => ({ id, terms: [] }) } as unknown as PlansService;
    const rules = checking(async (plan) => report(short(plan.id === 'p1' ? 4 : 8)));
    expect(await new PlanCheckSource(plans, rules).issuesFor(TEST_USER_ID)).toMatchObject({
      result: { issues: [{ credits: 4, plans: [1] }, { credits: 8, plans: [2] }] },
    });
  });

  it('numbers a plan once when its own report has the same issue twice', async () => {
    const plans = { list: async () => [{ id: 'p1' }], get: async (_userId: string, id: string) => ({ id, terms: [] }) } as unknown as PlansService;
    const rules = checking(async () => report(issue('Twice.'), issue('Twice.')));
    expect(await new PlanCheckSource(plans, rules).issuesFor(TEST_USER_ID)).toMatchObject({ engine: 'available', result: { issues: [listed('Twice.', [1])] } });
  });

  it('counts each plan as the planner does: its own issues by kind, placed in a term, with nothing merged across plans (#749)', async () => {
    const plans = { list: async () => [{ id: 'p1', name: 'Default plan' }, { id: 'p2', name: 'Generated plan' }], get: async (_userId: string, id: string) => ({ id, terms: [] }) } as unknown as PlansService;
    const shared = issue('In both plans.', 'violation');
    const reports: Record<string, ReturnType<typeof report>> = {
      p1: report(shared, issue('Worth a look.'), issue('Not recorded.', 'unknown'), { ...issue('Requirement short.', 'violation', null), code: 'requirement_not_covered' }),
      p2: report(shared, issue('Not recorded either.', 'unknown')),
    };
    const rules = checking(async (plan) => reports[plan.id]);
    const result = await new PlanCheckSource(plans, rules).issuesFor(TEST_USER_ID);
    expect(result).toMatchObject({ result: { plans: [checkedPlan(1, 'p1', counts(1, 1, 1), 1), checkedPlan(2, 'p2', counts(1, 0, 1))] } });
    expect(planCountFacts(result).map((f) => renderFact(f.fact, 'en'))).toEqual([
      'Plan check (rule engine): 1 violation, 1 worth a look, 1 not recorded yet; 1 requirement still short: open the planner for the list.',
      'Plan check (rule engine): 1 violation, 0 worth a look, 1 not recorded yet: open the planner for the list.',
    ]);
  });

  it("refers to plans by id and number, and puts no plan name in a tool result or in any text of the answer, which goes back to the model as history (#335, #749)", async () => {
    const NAME = "Lan's plan";
    const plans = {
      list: async () => [{ id: 'p1', name: NAME }, { id: 'p2', name: `What-if: ${NAME}` }],
      get: async (_userId: string, id: string) => ({ id, name: id === 'p1' ? NAME : `What-if: ${NAME}`, curriculum: { id: 'c1' }, terms: [] }),
    } as unknown as PlansService;
    const rules = checking(async (plan) => (plan.id === 'p2' ? report(issue('Only in the copy.')) : report()));
    const planIssues = new PlanCheckSource(plans, rules);
    const evidence = new TurnEvidence();
    const deps = { planIssues, audits: new FixedAuditSource({ engine: 'available', result: SYNTHETIC_AUDIT }) } as unknown as ToolDeps;
    const tool = advisorTools(deps, TEST_USER_ID, true, evidence, async () => true).find((t) => t.name === 'get_my_plan_issues')!;
    const first = JSON.stringify(await tool.handler({}));
    expect(first).not.toContain(NAME);
    expect(JSON.stringify(await tool.handler({}))).toBe(first);

    const llm = new FakeLlmService().replyChat({ tool: 'get_my_plan_issues', args: {} }, reply({ engineFacts: ['plan:issue:1'] }));
    const { advisor } = advisorFor({ llm, audits: new FixedAuditSource({ engine: 'available', result: SYNTHETIC_AUDIT }), planIssues });
    const answered = await ask(advisor, 'vi', [{ role: 'user', content: 'Does my plan break any rule?' }]);
    expect(JSON.stringify(answered)).not.toContain(NAME);
    expect(answered.segments.filter((seg) => seg.plans).map((seg) => [seg.text, seg.plans])).toEqual([
      ['Kiểm tra lộ trình (bộ máy quy tắc): ZZ001 không thuộc chương trình đào tạo này, nên không tính cho yêu cầu nào. (QĐ 1175/QĐ-KHTN Điều 7)', [{ number: 2, planId: 'p2' }]],
      ['Kiểm tra lộ trình (bộ máy quy tắc): 0 vi phạm, 1 cần xem lại, 0 chưa ghi nhận: mở trang Lộ trình để xem danh sách.', [{ number: 2, planId: 'p2' }]],
    ]);
  });
});

describe('plan references in the answer', () => {
  const ISSUE_IN_PLAN_2 = new FixedPlanIssuesSource({
    engine: 'available',
    result: { plans: [checkedPlan(1, 'p1', counts(0, 0, 0)), checkedPlan(2, 'p2')], issues: [{ ...issue('Only in the copy.'), plans: [2] }] },
  });
  const askWith = async (explanation: string | null) => {
    const llm = new FakeLlmService().replyChat({ tool: 'get_my_plan_issues', args: {} }, reply({ engineFacts: ['plan:issue:1'], explanation }));
    const { advisor } = advisorFor({ llm, audits: new FixedAuditSource({ engine: 'available', result: SYNTHETIC_AUDIT }), planIssues: ISSUE_IN_PLAN_2 });
    return summary(await ask(advisor, 'en', [{ role: 'user', content: 'Does my plan break any rule?' }]));
  };

  const PICKED = 'Plan check (rule engine): Only in the copy. (QĐ 1175/QĐ-KHTN Điều 7)';

  it('shows the fact the model picks', async () => {
    expect((await askWith(null)).facts).toContain(PICKED);
  });

  it('drops an explanation that names a plan by number, and keeps the fact', async () => {
    const run = await askWith('The issue sits in plan 2.');
    expect(run).toMatchObject({ outcome: 'partial', explanation: null });
    expect(run.reasons).toContain('number');
    expect(run.facts).toContain(PICKED);
  });
});

describe('real rule-engine output', () => {
  it('reaches the advisor as facts, so a renamed field fails here instead of dropping facts', () => {
    const rules = zzCurriculum();
    const audit = degreeAudit(rules, [graded('ZZA1', 4, 8)]);
    const ids = auditFacts(null, { engine: 'available', result: audit }).map((f) => f.id);
    expect(ids).toEqual(['audit:graduation', 'audit:credits', 'audit:gpa']);
    expect(audit.graduation.unmet.length).toBeGreaterThan(0);

    const codes = rules.groups.flatMap((g) => g.courses.map((c) => c.code));
    const report = checkPlan({
      planId: 'p1',
      rules: { ...rules, prerequisites: new Map(), offeringTerms: new Map(codes.map((c) => [c, [2]])) },
      transcript: [],
      terms: [{ term: term(2025, 1), placements: [{ kind: 'course', courseCode: codes[0]!, requirementGroupId: null, credits: null }] }],
      catalogCredits: new Map(),
      currentTerm: term(2025, 1),
    });
    expect(report.issues.length).toBeGreaterThan(0);
    expect(planFacts({ engine: 'available', result: report }).map((f) => f.id)).toEqual(report.issues.slice(0, 20).map((_, i) => `plan:issue:${i + 1}`));
  });

  it('reaches the advisor in Vietnamese, with the requirement named from the coverage', async () => {
    const rules = zzCurriculum();
    const report = checkPlan({ planId: 'p1', rules, transcript: [], terms: [], catalogCredits: new Map(), currentTerm: term(2025, 1) });
    const group = report.coverage.groups[0]!;
    const plans = { list: async () => [{ id: 'p1', name: 'Default plan' }], get: async (_userId: string, id: string) => ({ id, terms: [] }) } as unknown as PlansService;
    const source = new PlanCheckSource(plans, checking(async () => report));
    const facts = planFacts(await source.issuesFor(TEST_USER_ID)).filter((f) => f.id.startsWith('plan:issue:')).map((f) => renderFact(f.fact, 'vi'));
    expect(facts.some((f) => f.includes(`Khi hoàn tất kế hoạch, ${group.name} vẫn còn thiếu`))).toBe(true);
    for (const [i, fact] of facts.entries()) expect(fact).not.toContain(report.issues[i]!.message);
  });
});

describe('the rule results beside a record fact', () => {
  const AUDIT_LINE = 'Degree audit (rule engine): not complete, 1 condition not met: open the degree audit for the list.';
  const planLine = (flags: number) => `Plan check (rule engine): 0 violations, ${flags} worth a look, 0 not recorded yet: open the planner for the list.`;
  const flagged = (...issues: ReturnType<typeof issue>[]) =>
    new FixedPlanIssuesSource({ engine: 'available', result: { plans: [checkedPlan(1, 'p1', counts(0, issues.length, 0))], issues } });
  const TWO_ISSUES = flagged(issue('First synthetic issue.'), issue('Second synthetic issue.'));
  const askWith = async (tool: string, engineFacts: string[], planIssues: PlanIssuesSource = TWO_ISSUES) => {
    const llm = new FakeLlmService().replyChat({ tool, args: {} }, reply({ engineFacts }));
    const { advisor } = advisorFor({ llm, audits: new FixedAuditSource({ engine: 'available', result: SYNTHETIC_AUDIT }), planIssues });
    return summary(await ask(advisor, 'en', [{ role: 'user', content: 'How many credits do I still need to graduate?' }])).facts;
  };

  it('shows the fact that answers first, then one short line each for the audit and the plan check (#465)', async () => {
    const nine = flagged(...Array.from({ length: 9 }, (_, i) => issue(`Synthetic issue ${i + 1}.`)));
    expect(await askWith('get_my_audit', ['audit:gpa'], nine)).toEqual([
      'Degree audit (rule engine): accumulated average 6.50 over 7 graded credits.',
      AUDIT_LINE,
      planLine(9),
    ]);
  });

  it('shows the picked plan issue first, then the audit’s status and the plan check’s count, when the model reads only the plan check', async () => {
    expect(await askWith('get_my_plan_issues', ['plan:issue:2'])).toEqual(['Plan check (rule engine): Second synthetic issue. (QĐ 1175/QĐ-KHTN Điều 7)', AUDIT_LINE, planLine(2)]);
  });

  it('always shows the audit’s status and the plan issue count, whatever the model picks', async () => {
    expect(await askWith('get_my_audit', ['record:CSC10001:2024-1'])).toEqual(['Your transcript: CSC10001, 4 credits, term 1 of 2024–2025, graded, grade 8.5.', AUDIT_LINE, planLine(2)]);
  });

  it('shows the whole audit, one condition an item, and no short line, when the model picks the audit itself', async () => {
    expect(await askWith('get_my_audit', ['audit:graduation', 'plan:issue:1', 'plan:issue:2'])).toEqual([
      'Degree audit (rule engine): not complete. Conditions not met:',
      '• Core: CSC10002',
      'Conditions the engine cannot check: Language standard.',
      'Plan check (rule engine): First synthetic issue. (QĐ 1175/QĐ-KHTN Điều 7)',
      'Plan check (rule engine): Second synthetic issue. (QĐ 1175/QĐ-KHTN Điều 7)',
      planLine(2),
    ]);
  });

  it('lists five plans with issues beside a record fact and counts the rest (#749)', async () => {
    const seven = new FixedPlanIssuesSource({
      engine: 'available',
      result: { plans: Array.from({ length: 7 }, (_, i) => checkedPlan(i + 1, `p${i + 1}`, counts(0, 1, 0))), issues: [issue('First synthetic issue.')] },
    });
    const facts = await askWith('get_my_audit', ['audit:gpa'], seven);
    expect(facts.slice(2)).toEqual([...Array.from({ length: 5 }, () => planLine(1)), 'Plan check (rule engine): …and 2 more plans with issues: open the planner for the list.']);
  });

  it('shows no plan line for plans with nothing to report', async () => {
    const clean = new FixedPlanIssuesSource({ engine: 'available', result: { plans: [checkedPlan(1, 'p1', counts(0, 0, 0))], issues: [] } });
    expect(await askWith('get_my_audit', ['audit:gpa'], clean)).toEqual(['Degree audit (rule engine): accumulated average 6.50 over 7 graded credits.', AUDIT_LINE]);
  });

  it('keeps the record and the audit when the plan check fails, and says the plans were not checked', async () => {
    class FailingPlanCheck extends PlanIssuesSource {
      issuesFor(): Promise<never> {
        return Promise.reject(new Error('synthetic plan read failure'));
      }
    }
    expect(await askWith('get_my_audit', ['record:CSC10001:2024-1'], new FailingPlanCheck())).toEqual([
      'Your transcript: CSC10001, 4 credits, term 1 of 2024–2025, graded, grade 8.5.',
      AUDIT_LINE,
      'The rule engine could not check your plans this time: open the planner to see the check.',
    ]);
  });

  it('keeps the plan issues when the audit fails, and says the audit was not run', async () => {
    class FailingAudit extends AuditSource {
      auditFor(): Promise<never> {
        return Promise.reject(new Error('synthetic audit failure'));
      }
    }
    const llm = new FakeLlmService().replyChat({ tool: 'get_my_plan_issues', args: {} }, reply({ engineFacts: ['plan:issue:1'] }));
    const { advisor } = advisorFor({ llm, audits: new FailingAudit(), planIssues: TWO_ISSUES });
    expect(summary(await ask(advisor, 'en', [{ role: 'user', content: 'Does my plan break any rule?' }])).facts).toEqual([
      'Plan check (rule engine): First synthetic issue. (QĐ 1175/QĐ-KHTN Điều 7)',
      'The rule engine could not run your degree audit this time: open the degree audit to see the check.',
      planLine(2),
    ]);
  });
});

describe('the credits question (#749)', () => {
  it('answers with the engine’s credit range for next term', async () => {
    const llm = new FakeLlmService().replyChat({ tool: 'get_my_plan_issues', args: {} }, reply({ engineFacts: ['audit:next_term_load'] }));
    const audits = new FixedAuditSource({ engine: 'available', result: { ...SYNTHETIC_AUDIT, nextTermLoad: NEXT_TERM_LOAD } });
    const { advisor } = advisorFor({ llm, audits, planIssues: new FixedPlanIssuesSource({ engine: 'available', result: { plans: [], issues: [] } }) });
    const run = summary(await ask(advisor, 'en', [{ role: 'user', content: 'How many credits can I register for next term?' }]));
    expect(run.facts[0]).toBe(
      'Credit limits (rule engine): for term 2 of 2026–2027 you may register 9 to 22 credits (CV 1856/KHTN-ĐT, QĐ 3087/QĐ-KHTN Điều 7.6.a; QĐ 1175/QĐ-KHTN Điều 7.2).',
    );
  });
});

describe('PublishedGuideSource', () => {
  it('passes on each published text’s title, keywords, version and out-of-date flag, and nothing else of the guide', async () => {
    const text = { title: 'Xem điểm', keywords: ['bảng điểm'], portal: { name: 'Cổng thử', url: 'https://example.com' }, version: 2, lastCheckedOn: '2026-01-02', outOfDate: true };
    const guides = { list: async () => [{ id: 'zz-grades', group: 'records-and-certificates', texts: { vi: text } }] } as unknown as GuidesService;
    expect(await new PublishedGuideSource(guides).published()).toEqual([{ id: 'zz-grades', texts: { vi: { title: 'Xem điểm', keywords: ['bảng điểm'], version: 2, outOfDate: true } } }]);
  });
});
