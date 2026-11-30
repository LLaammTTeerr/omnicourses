import { describe, expect, it } from 'vitest';
import { FakeLlmService } from '../ai/testing/fake-llm.service.js';
import type { PlansService } from '../plans/plans.service.js';
import type { RulesService } from '../rules/rules.service.js';
import type { AuditOutcome } from '../rules/types.js';
import { DegreeAuditSource, PlanCheckSource } from './main-sources.js';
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
const issue = (message: string) => ({ message, citation: 'QĐ 1175/QĐ-KHTN Điều 7' });

const rulesAnswering = (outcome: AuditOutcome) => ({ auditFor: async () => outcome }) as unknown as RulesService;

describe('DegreeAuditSource', () => {
  it('passes the audit on, and names why there is none', async () => {
    const audit = SYNTHETIC_AUDIT as unknown as Extract<AuditOutcome, { status: 'ok' }>['audit'];
    expect(await new DegreeAuditSource(rulesAnswering({ status: 'ok', audit })).auditFor(TEST_USER_ID)).toEqual({ engine: 'available', result: audit });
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
        return { issues: [issue(`issue of ${plan.id}`)] };
      },
    } as unknown as RulesService;
    const result = await new PlanCheckSource(plans, rules).issuesFor(TEST_USER_ID);
    expect(checked).toEqual([`p1:${TEST_USER_ID}`, `p2:${TEST_USER_ID}`]);
    expect(result).toEqual({ engine: 'available', result: { issues: [issue('issue of p1'), issue('issue of p2')] } });
    expect(JSON.stringify(result)).not.toContain('Synthetic plan');
  });
});

describe('the rule results beside a record fact', () => {
  const askWith = async (tool: string, engineFacts: string[]) => {
    const llm = new FakeLlmService().replyChat({ tool, args: {} }, reply({ engineFacts }));
    const { advisor } = advisorFor({
      llm,
      audits: new FixedAuditSource({ engine: 'available', result: SYNTHETIC_AUDIT }),
      planIssues: new FixedPlanIssuesSource({ engine: 'available', result: { issues: [issue('First synthetic issue.'), issue('Second synthetic issue.')] } }),
    });
    return summary(await ask(advisor, 'en', [{ role: 'user', content: 'How many credits do I still need to graduate?' }])).facts;
  };

  it('shows the unmet conditions when the model reads only the plan check', async () => {
    expect(await askWith('get_my_plan_issues', ['plan:issue:2'])).toEqual([
      'Degree audit (rule engine): not complete. Conditions not met: Core: CSC10002. Conditions the engine cannot check: Language standard.',
      'Plan check (rule engine): Second synthetic issue. (QĐ 1175/QĐ-KHTN Điều 7)',
      'Plan check (rule engine): First synthetic issue. (QĐ 1175/QĐ-KHTN Điều 7)',
    ]);
  });

  it('always shows the unmet conditions and every plan issue, whatever the model picks', async () => {
    const facts = await askWith('get_my_audit', ['record:CSC10001:2024-1']);
    expect(facts).toEqual([
      'Degree audit (rule engine): not complete. Conditions not met: Core: CSC10002. Conditions the engine cannot check: Language standard.',
      'Your transcript: CSC10001, 4 credits, term 1 of 2024–2025, graded, grade 8.5.',
      'Plan check (rule engine): First synthetic issue. (QĐ 1175/QĐ-KHTN Điều 7)',
      'Plan check (rule engine): Second synthetic issue. (QĐ 1175/QĐ-KHTN Điều 7)',
    ]);
  });
});
