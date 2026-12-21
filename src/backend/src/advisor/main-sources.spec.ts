import { describe, expect, it } from 'vitest';
import { FakeLlmService } from '../ai/testing/fake-llm.service.js';
import type { GuidesService } from '../guides/guides.service.js';
import type { PlansService } from '../plans/plans.service.js';
import type { RulesService } from '../rules/rules.service.js';
import { degreeAudit } from '../rules/audit.js';
import { checkPlan } from '../rules/plan-issues.js';
import { graded, term, zzCurriculum } from '../rules/testing/fixtures.js';
import type { AuditOutcome, PlanIssueKind } from '../rules/types.js';
import type { Term } from '../terms/term.js';
import type { TranscriptEntry } from '../transcript/transcript-entry.js';
import { AuditSource, PlanIssuesSource } from './advisor-sources.js';
import { advisorTools, type ToolDeps, TurnEvidence } from './advisor-tools.js';
import { auditFacts, citablePlanCheck, planCountFacts, planFacts, renderFact } from './engine-facts.js';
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
const checkedPlan = (number: number, name: string, c = counts(0, 1, 0)) => ({ number, name, counts: c });

const NEXT_TERM_LOAD = { term: term(2026, 2), min: 9, max: 22, minimumCitation: 'CV 1856/KHTN-ĐT, QĐ 3087/QĐ-KHTN Điều 7.6.a', maximumCitation: 'QĐ 1175/QĐ-KHTN Điều 7.2' };
const rulesAnswering = (outcome: AuditOutcome) =>
  ({ auditFor: async () => outcome, nextTermLoadFor: async () => (outcome.status === 'ok' ? NEXT_TERM_LOAD : null) }) as unknown as RulesService;

describe('DegreeAuditSource', () => {
  const TYPED_NAME = 'Synthetic course name the student typed';
  const typedName = (entry: TranscriptEntry): TranscriptEntry => ({ ...entry, courseName: TYPED_NAME });
  const audit = degreeAudit(zzCurriculum(), [typedName(graded('ZZA1', 4, 8)), typedName(graded('ZZQ1', 3, 7))]);
  const available = () => new DegreeAuditSource(rulesAnswering({ status: 'ok', audit })).auditFor(TEST_USER_ID);

  it('sends course codes and no course name typed on the transcript, as the consent text promises (ADR 0003)', async () => {
    expect(JSON.stringify(audit)).toContain(TYPED_NAME);
    const sent = JSON.stringify(await available());
    expect(sent).not.toContain(TYPED_NAME);
    expect(sent).toContain('ZZQ1');
  });

  it('keeps every fact the advisor shows from the audit', async () => {
    expect(auditFacts(null, await available())).toEqual([...auditFacts(null, { engine: 'available', result: audit }), expect.objectContaining({ id: 'audit:next_term_load' })]);
  });

  it('passes the summary of the audit on, and names why there is none', async () => {
    expect(await available()).toEqual({ engine: 'available', result: { ...auditSummary(audit), nextTermLoad: NEXT_TERM_LOAD } });
    expect(await new DegreeAuditSource(rulesAnswering({ status: 'onboarding_required' })).auditFor(TEST_USER_ID)).toEqual({ engine: 'unavailable', reason: 'onboarding_required' });
    expect(await new DegreeAuditSource(rulesAnswering({ status: 'curriculum_not_found', programCode: 'ZZ', cohortYear: 2099 })).auditFor(TEST_USER_ID)).toEqual({
      engine: 'unavailable',
      reason: 'curriculum_not_found',
    });
  });
});

describe('PlanCheckSource', () => {
  it("checks every plan of the student and lists all their issues, without plan names", async () => {
    const checked: string[] = [];
    const plans = {
      list: async (userId: string) => (userId === TEST_USER_ID ? [{ id: 'p1', name: 'Synthetic plan A' }, { id: 'p2', name: 'Synthetic plan B' }] : []),
      get: async (_userId: string, id: string) => ({ id, curriculum: { id: 'c1' }, terms: [] }),
    } as unknown as PlansService;
    const rules = {
      issuesFor: async (plan: { id: string }, userId: string | null) => {
        checked.push(`${plan.id}:${userId}`);
        return report(issue(`issue of ${plan.id}`));
      },
    } as unknown as RulesService;
    const result = await new PlanCheckSource(plans, rules).issuesFor(TEST_USER_ID);
    expect(checked).toEqual([`p1:${TEST_USER_ID}`, `p2:${TEST_USER_ID}`]);
    expect(result).toEqual({
      engine: 'available',
      result: { plans: [checkedPlan(1, 'Synthetic plan A'), checkedPlan(2, 'Synthetic plan B')], issues: [listed('issue of p1', [1]), listed('issue of p2', [2])] },
    });
    expect(JSON.stringify(citablePlanCheck(result))).not.toContain('Synthetic plan');
  });

  it('gives an issue once, numbered with every plan that has it, when a plan and its What-if copy both have it', async () => {
    const plans = {
      list: async () => [{ id: 'p1' }, { id: 'p1-copy' }],
      get: async (_userId: string, id: string) => ({ id }),
    } as unknown as PlansService;
    const rules = { issuesFor: async () => report(issue('Same synthetic issue.')) } as unknown as RulesService;
    expect(await new PlanCheckSource(plans, rules).issuesFor(TEST_USER_ID)).toMatchObject({
      engine: 'available',
      result: { issues: [listed('Same synthetic issue.', [1, 2])] },
    });
  });

  it('numbers a plan once when its own report has the same issue twice', async () => {
    const plans = { list: async () => [{ id: 'p1' }], get: async (_userId: string, id: string) => ({ id }) } as unknown as PlansService;
    const rules = { issuesFor: async () => report(issue('Twice.'), issue('Twice.')) } as unknown as RulesService;
    expect(await new PlanCheckSource(plans, rules).issuesFor(TEST_USER_ID)).toMatchObject({ engine: 'available', result: { issues: [listed('Twice.', [1])] } });
  });

  it('counts each plan as the planner does: its own issues by kind, placed in a term, with nothing merged across plans (#749)', async () => {
    const plans = { list: async () => [{ id: 'p1', name: 'Default plan' }, { id: 'p2', name: 'Generated plan' }], get: async (_userId: string, id: string) => ({ id }) } as unknown as PlansService;
    const shared = issue('In both plans.', 'violation');
    const reports: Record<string, ReturnType<typeof report>> = {
      p1: report(shared, issue('Worth a look.'), issue('Not recorded.', 'unknown'), issue('Requirement short.', 'violation', null)),
      p2: report(shared, issue('Not recorded either.', 'unknown')),
    };
    const rules = { issuesFor: async (plan: { id: string }) => reports[plan.id] } as unknown as RulesService;
    const result = await new PlanCheckSource(plans, rules).issuesFor(TEST_USER_ID);
    expect(result).toMatchObject({ result: { plans: [checkedPlan(1, 'Default plan', counts(1, 1, 1)), checkedPlan(2, 'Generated plan', counts(1, 0, 1))] } });
    expect(planCountFacts(result).map((f) => renderFact(f.fact, 'en'))).toEqual([
      'Plan check (rule engine), "Default plan": 1 violation, 1 worth a look, 1 not recorded yet: open the planner for the list.',
      'Plan check (rule engine), "Generated plan": 1 violation, 0 worth a look, 1 not recorded yet: open the planner for the list.',
    ]);
  });

  it("names plans in the facts the student sees, never in the tool result the model reads, and keeps the numbers across calls", async () => {
    const plans = {
      list: async () => [{ id: 'p1', name: "Lan's plan" }, { id: 'p2', name: "What-if: Lan's plan" }],
      get: async (_userId: string, id: string) => ({ id, name: id === 'p1' ? "Lan's plan" : "What-if: Lan's plan", curriculum: { id: 'c1' }, terms: [] }),
    } as unknown as PlansService;
    const rules = { issuesFor: async (plan: { id: string }) => (plan.id === 'p2' ? report(issue('Only in the copy.')) : report()) } as unknown as RulesService;
    const evidence = new TurnEvidence();
    const deps = { planIssues: new PlanCheckSource(plans, rules), audits: new FixedAuditSource({ engine: 'available', result: SYNTHETIC_AUDIT }) } as unknown as ToolDeps;
    const tool = advisorTools(deps, TEST_USER_ID, true, evidence, async () => true).find((t) => t.name === 'get_my_plan_issues')!;
    const first = JSON.stringify(await tool.handler({}));
    const second = JSON.stringify(await tool.handler({}));
    expect(first).not.toContain("Lan's plan");
    expect(second).toBe(first);
    expect(renderFact(evidence.facts.get('plan:issue:1')!, 'vi')).toBe('Kiểm tra lộ trình (bộ máy quy tắc), "What-if: Lan\'s plan": ZZ001 không thuộc chương trình đào tạo này, nên không tính cho yêu cầu nào. (QĐ 1175/QĐ-KHTN Điều 7)');
    expect(renderFact(evidence.facts.get('plan:issue:1')!, 'en')).toBe('Plan check (rule engine), "What-if: Lan\'s plan": Only in the copy. (QĐ 1175/QĐ-KHTN Điều 7)');
  });
});

describe('plan labels in the answer', () => {
  const ISSUE_IN_PLAN_2 = new FixedPlanIssuesSource({
    engine: 'available',
    result: { plans: [checkedPlan(1, 'Default plan', counts(0, 0, 0)), checkedPlan(2, 'Second try')], issues: [{ ...issue('Only in the copy.'), plans: [2] }] },
  });
  const askWith = async (explanation: string | null) => {
    const llm = new FakeLlmService().replyChat({ tool: 'get_my_plan_issues', args: {} }, reply({ engineFacts: ['plan:issue:1'], explanation }));
    const { advisor } = advisorFor({ llm, audits: new FixedAuditSource({ engine: 'available', result: SYNTHETIC_AUDIT }), planIssues: ISSUE_IN_PLAN_2 });
    return summary(await ask(advisor, 'en', [{ role: 'user', content: 'Does my plan break any rule?' }]));
  };

  const PICKED = 'Plan check (rule engine), "Second try": Only in the copy. (QĐ 1175/QĐ-KHTN Điều 7)';

  it('shows the plan name in the fact the model picks', async () => {
    expect((await askWith(null)).facts).toContain(PICKED);
  });

  it('drops an explanation that names a plan by number, and keeps the fact that names it', async () => {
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
    const plans = { list: async () => [{ id: 'p1', name: 'Default plan' }], get: async (_userId: string, id: string) => ({ id }) } as unknown as PlansService;
    const source = new PlanCheckSource(plans, { issuesFor: async () => report } as unknown as RulesService);
    const facts = planFacts(await source.issuesFor(TEST_USER_ID)).filter((f) => f.id.startsWith('plan:issue:')).map((f) => renderFact(f.fact, 'vi'));
    expect(facts.some((f) => f.includes(`Khi hoàn tất kế hoạch, ${group.name} vẫn còn thiếu`))).toBe(true);
    for (const [i, fact] of facts.entries()) expect(fact).not.toContain(report.issues[i]!.message);
  });
});

describe('the rule results beside a record fact', () => {
  const AUDIT_LINE = 'Degree audit (rule engine): not complete, 1 condition not met: open the degree audit for the list.';
  const planLine = (flags: number) => `Plan check (rule engine), "Default plan": 0 violations, ${flags} worth a look, 0 not recorded yet: open the planner for the list.`;
  const flagged = (...issues: ReturnType<typeof issue>[]) =>
    new FixedPlanIssuesSource({ engine: 'available', result: { plans: [checkedPlan(1, 'Default plan', counts(0, issues.length, 0))], issues } });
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

  it('shows the whole audit line, and no short one, when the model picks the audit itself', async () => {
    expect(await askWith('get_my_audit', ['audit:graduation', 'plan:issue:1', 'plan:issue:2'])).toEqual([
      'Degree audit (rule engine): not complete. Conditions not met: Core: CSC10002. Conditions the engine cannot check: Language standard.',
      'Plan check (rule engine): First synthetic issue. (QĐ 1175/QĐ-KHTN Điều 7)',
      'Plan check (rule engine): Second synthetic issue. (QĐ 1175/QĐ-KHTN Điều 7)',
      planLine(2),
    ]);
  });

  it('shows no plan line for plans with nothing to report', async () => {
    const clean = new FixedPlanIssuesSource({ engine: 'available', result: { plans: [checkedPlan(1, 'Default plan', counts(0, 0, 0))], issues: [] } });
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
