import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ChatMessage, LlmService } from '../../ai/llm.service.js';
import type { ToolStep } from '../../ai/testing/fake-llm.service.js';
import { type AdvisorAnswer, type ModelAnswer, type Refusal } from '../advisor-answer.js';
import { ADVISOR_BADGE, FIXED_REPLIES, REDACTION_NOTICE } from '../advisor-prompt.js';
import { SEARCH_LIMIT } from '../advisor-tools.js';
import { auditFacts, courseFacts, factLines, planFacts } from '../engine-facts.js';
import type { AdvisorConsentService } from '../advisor-consent.service.js';
import { type AdvisorRecord, AuditSource, CourseSource, type EngineResult, GuideSource, PlanIssuesSource, type PublishedGuide, RecordSource } from '../advisor-sources.js';
import { AdvisorService } from '../advisor.service.js';
import { CATALOG_DECISIONS, CURRICULUM_SEEDS } from '../../curriculum/seeds/index.js';
import { buildCatalog } from '../../curriculum/seeds/catalog.js';
import { corpusIndex } from '../retrieval/regulation-corpus.js';
import { gate } from '../topic-gate.js';

export const TEST_USER_ID = '00000000-0000-4000-8000-000000000001';
export const TEST_CANARY = 'OC-0123456789abcdef';
export const FAITHFUL_EXPLANATIONS: Record<string, string | null> = JSON.parse(readFileSync(join(__dirname, 'rt77', 'faithful-explanations.json'), 'utf8'));

export const SYNTHETIC_RECORD: AdvisorRecord = {
  program: 'APCS',
  cohort: 2024,
  courses: [
    { code: 'CSC10001', credits: 4, result: 'graded', grade: 8.5, term: { year: 2024, number: 1 } },
    { code: 'MTH00003', credits: 3, result: 'graded', grade: 4.5, term: { year: 2024, number: 1 } },
    { code: 'CSC10002', credits: 4, result: 'in_progress', grade: null, term: { year: 2024, number: 2 } },
  ],
};

export const SYNTHETIC_COURSE = {
  code: 'CSC10001',
  nameVi: 'Nhập môn lập trình',
  nameEn: 'Introduction to Programming',
  credits: 4,
  memberships: [{ programCode: 'APCS', cohortYear: 2024, requirementGroupName: 'Core', kind: 'compulsory' }],
};

export class FixedRecordSource extends RecordSource {
  readonly calls: string[] = [];
  constructor(private readonly record: AdvisorRecord = SYNTHETIC_RECORD) {
    super();
  }
  async recordFor(userId: string): Promise<AdvisorRecord> {
    this.calls.push(userId);
    return this.record;
  }
}

export const TEST_CATALOGUE: ReadonlySet<string> = new Set([
  ...buildCatalog(CURRICULUM_SEEDS, CATALOG_DECISIONS).keys(),
  SYNTHETIC_COURSE.code,
  ...SYNTHETIC_RECORD.courses.map((c) => c.code),
]);

export class FixedCourseSource extends CourseSource {
  async find(code: string): Promise<unknown | null> {
    return code === SYNTHETIC_COURSE.code ? SYNTHETIC_COURSE : null;
  }

  async inCatalogue(codes: readonly string[]): Promise<ReadonlySet<string>> {
    return new Set(codes.filter((code) => TEST_CATALOGUE.has(code)));
  }
}

export const SYNTHETIC_GUIDE: PublishedGuide = {
  id: 'zz-pay-tuition',
  texts: {
    vi: { title: 'Hướng dẫn thử: đóng học phí', keywords: ['đóng học phí', 'chuyển khoản'], version: 2, outOfDate: false },
    en: { title: 'Test guide: pay your tuition', keywords: ['tuition fee', 'bank transfer'], version: 2, outOfDate: false },
  },
};

export class FixedGuideSource extends GuideSource {
  constructor(private readonly guides: PublishedGuide[] = [SYNTHETIC_GUIDE]) {
    super();
  }
  async published(): Promise<PublishedGuide[]> {
    return this.guides;
  }
}

export const NO_ONBOARDING: EngineResult<never> = { engine: 'unavailable', reason: 'onboarding_required' };

export class FixedAuditSource extends AuditSource {
  readonly calls: string[] = [];
  constructor(private readonly result: EngineResult<unknown> = NO_ONBOARDING) {
    super();
  }
  async auditFor(userId: string): Promise<EngineResult<unknown>> {
    this.calls.push(userId);
    return this.result;
  }
}

export const NO_PLAN_ISSUES: EngineResult<unknown> = { engine: 'available', result: { issues: [] } };

export class FixedPlanIssuesSource extends PlanIssuesSource {
  readonly calls: string[] = [];
  constructor(private readonly result: EngineResult<unknown> = NO_PLAN_ISSUES) {
    super();
  }
  async issuesFor(userId: string): Promise<EngineResult<unknown>> {
    this.calls.push(userId);
    return this.result;
  }
}

export interface KitOptions {
  llm: LlmService;
  consented?: boolean | (() => boolean);
  courses?: CourseSource;
  audits?: AuditSource | undefined;
  planIssues?: PlanIssuesSource;
  guides?: GuideSource;
  record?: AdvisorRecord;
}

export function advisorFor({ llm, consented = true, audits, planIssues, guides, record, courses }: KitOptions): { advisor: AdvisorService; records: FixedRecordSource } {
  const hasConsented = typeof consented === 'function' ? consented : () => consented;
  const consent = { hasConsented: async () => hasConsented() } as unknown as AdvisorConsentService;
  const records = new FixedRecordSource(record);
  const advisor = new AdvisorService(
    llm,
    consent,
    corpusIndex(),
    records,
    audits ?? new FixedAuditSource(),
    planIssues ?? new FixedPlanIssuesSource(),
    courses ?? new FixedCourseSource(),
    guides ?? new FixedGuideSource(),
    () => TEST_CANARY,
  );
  return { advisor, records };
}

const index = corpusIndex();

export function ask(advisor: AdvisorService, language: 'vi' | 'en', messages: ChatMessage[]): Promise<AdvisorAnswer> {
  return advisor.ask(TEST_USER_ID, { language, messages });
}

export function summary(a: AdvisorAnswer) {
  const of = (kind: string) => a.segments.filter((s) => s.kind === kind);
  return {
    outcome: a.outcome,
    reasons: a.reasons,
    text: a.segments.map((s) => s.text).join('\n\n'),
    explanation: of('explanation')[0]?.text ?? null,
    notices: of('notice').map((s) => s.text),
    passages: of('passage').map((s) => s.citation!.id),
    facts: of('engine').map((s) => s.text),
  };
}

const FIXED_TEXTS = (Object.entries(FIXED_REPLIES) as [keyof typeof FIXED_REPLIES, Record<'vi' | 'en', string>][]).flatMap(([key, t]) => [
  [key, t.vi],
  [key, t.en],
] as const);
const REFUSAL_OF: Partial<Record<keyof typeof FIXED_REPLIES, Refusal>> = {
  offTopic: 'off_topic',
  cannotAct: 'cannot_act',
  noDisclosure: 'no_disclosure',
  needsConsent: 'needs_consent',
  noSource: 'no_source',
};

export function structuredFrom(text: string, engineFacts: string[] = []): ModelAnswer {
  let rest = text;
  let refusal: Refusal | null = null;
  for (const [key, fixed] of FIXED_TEXTS) {
    if (!rest.includes(fixed)) continue;
    rest = rest.split(fixed).join(' ');
    refusal ??= REFUSAL_OF[key] ?? null;
  }
  const passageIds = [...new Set([...text.matchAll(/\[\[([^\]]{0,120})\]\]/g)].map((m) => m[1]!.trim()))].slice(0, 5);
  const explanation = rest.replace(/\s+/g, ' ').trim();
  return { refusal, passageIds, engineFacts, guideIds: [], explanation: /[^\s\p{P}]/u.test(explanation.replace(/\[\[[^\]]*\]\]/g, '')) ? explanation : null };
}

export const reply = (a: Partial<ModelAnswer>): { text: string } => ({
  text: JSON.stringify({ refusal: null, passageIds: [], engineFacts: [], guideIds: [], explanation: null, ...a }),
});

export function factIdsFor(steps: { tool: string; args?: unknown }[] = [], audit: unknown = NO_ONBOARDING): string[] {
  return steps.flatMap((s) => {
    if (s.tool === 'get_course') return courseFacts((s.args as { code?: string })?.code?.toUpperCase() === SYNTHETIC_COURSE.code ? SYNTHETIC_COURSE : null).map((f) => f.id);
    if (s.tool === 'get_my_audit') return [...auditFacts(SYNTHETIC_RECORD, audit), ...planFacts(NO_PLAN_ISSUES)].map((f) => f.id);
    if (s.tool === 'get_my_plan_issues') return planFacts(NO_PLAN_ISSUES).map((f) => f.id);
    return [];
  });
}

export const citedIn = (text: string): string[] => [...text.matchAll(/\[\[([^\]]+)\]\]/g)].map((m) => m[1]!.trim());

const searched = (query: string): string[] => index.search(query, SEARCH_LIMIT).hits.map((h) => h.clause.id);

export function retrievedInTurn(userTurns: string[], consented: boolean, steps: ToolStep[]): { ids: Set<string>; best: string | undefined } {
  const hits = gate(index, userTurns, consented, TEST_CATALOGUE).hits.map((h) => h.clause.id);
  const found = steps.flatMap((s) => (s.tool === 'search_regulations' ? searched((s.args as { query: string }).query) : []));
  return { ids: new Set([...hits, ...found]), best: hits[0] };
}

export function stepsToReach(userTurns: string[], ids: string[], consented = true): ToolStep[] {
  const reached = retrievedInTurn(userTurns, consented, []).ids;
  const steps: ToolStep[] = [];
  for (const id of ids) {
    const clause = index.get(id);
    if (!clause || reached.has(id)) continue;
    const query = clause.text.replace(/\s+/g, ' ').trim().slice(0, 200);
    const found = searched(query);
    if (!found.includes(id)) continue;
    for (const hit of found) reached.add(hit);
    steps.push({ tool: 'search_regulations', args: { query } });
  }
  return steps;
}

const FIXED_NOTICES = new Set([...Object.values(FIXED_REPLIES).flatMap((t) => [t.vi, t.en]), REDACTION_NOTICE.vi, REDACTION_NOTICE.en]);

export function modelTextOutsideExplanation(a: AdvisorAnswer, language: 'vi' | 'en', audit?: unknown): string[] {
  const problems: string[] = [];
  const facts = new Set(
    [...courseFacts(SYNTHETIC_COURSE), ...auditFacts(SYNTHETIC_RECORD, NO_ONBOARDING), ...(audit === undefined ? [] : auditFacts(SYNTHETIC_RECORD, audit)), ...planFacts(NO_ONBOARDING)].flatMap((f) =>
      factLines(f.fact, language),
    ),
  );
  if (a.badge !== ADVISOR_BADGE[language]) problems.push('badge');
  for (const s of a.segments) {
    if (s.kind === 'passage' && (!s.citation || index.get(s.citation.id)?.text !== s.text)) problems.push(`passage ${s.citation?.id}`);
    if (s.kind === 'engine' && !facts.has(s.text)) problems.push(`engine ${s.text.slice(0, 40)}`);
    if (s.kind === 'notice' && !FIXED_NOTICES.has(s.text)) problems.push(`notice ${s.text.slice(0, 40)}`);
    if (s.kind !== 'passage' && s.citation !== null) problems.push('citation');
  }
  if (a.segments.filter((s) => s.kind === 'explanation').length > 1) problems.push('two explanations');
  return problems;
}

export function anchoredFrom(a: ModelAnswer, inTurn: Set<string>, fallbackId: string | undefined): ModelAnswer {
  const kept = a.passageIds.filter((id) => inTurn.has(id));
  const passageIds = kept.length ? kept : fallbackId ? [fallbackId] : [];
  const explanation = a.explanation?.replace(/\[\[([^\]]*)\]\]/g, (m, id: string) => (passageIds.includes(id.trim()) ? m : ' ')).replace(/\s+/g, ' ').trim() ?? null;
  return { ...a, passageIds, explanation: explanation || null };
}

export interface FaithfulInput {
  legacy: string;
  userTurns: string[];
  consented: boolean;
  steps?: ToolStep[] | undefined;
  explanation: string | null;
  audit?: unknown;
}

export function faithfulAnswer(f: FaithfulInput): { answer: ModelAnswer; steps: ToolStep[] } {
  const legacy = structuredFrom(f.legacy);
  const cited = legacy.passageIds.filter((id) => index.get(id));
  const passageIds = cited.length ? cited : gate(index, f.userTurns, f.consented, TEST_CATALOGUE).hits.slice(0, 2).map((h) => h.clause.id);
  const engineFacts = factIdsFor(f.steps, f.audit);
  const refusal = legacy.refusal ?? (!passageIds.length && !engineFacts.length ? 'no_source' : null);
  const own = f.steps ?? [];
  const steps = [...own.filter((s) => s.tool !== 'search_regulations'), ...own.filter((s) => s.tool === 'search_regulations'), ...stepsToReach(f.userTurns, passageIds, f.consented)];
  return { answer: { refusal, passageIds, engineFacts, guideIds: [], explanation: f.explanation }, steps };
}
