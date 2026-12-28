import { Logger } from '@nestjs/common';
import { z } from 'zod';
import type { ChatTool } from '../ai/llm.service.js';
import { logFailure } from '../common/failure-kind.js';
import type { AuditSource, CourseSource, EngineResult, GuideSource, PlanIssuesSource, PublishedGuide, PublishedGuideText, RecordSource } from './advisor-sources.js';
import { auditFacts, citablePlanCheck, courseFacts, type EngineFact, type IdentifiedFact, MAX_PLAN_ISSUES, NO_PLAN_ID, planCountFacts, planFacts, PLANNED_TERM_PREFIX } from './engine-facts.js';
import { type ClauseIndex, type IndexedClause, placeOf } from './retrieval/clause-index.js';
import { contentWords } from './retrieval/text.js';

export class TurnEvidence {
  readonly clauses = new Map<string, IndexedClause>();
  readonly facts = new Map<string, EngineFact>();
  readonly guides = new Map<string, PublishedGuide>();
  searchedGuides = false;

  addGuides(guides: PublishedGuide[]): void {
    this.searchedGuides = true;
    for (const g of guides) this.guides.set(g.id, g);
  }

  addClauses(clauses: IndexedClause[]): void {
    for (const c of clauses) this.clauses.set(c.id, c);
  }

  addFacts(facts: IdentifiedFact[]): string[] {
    for (const f of facts) this.facts.set(f.id, f.fact);
    return facts.map((f) => f.id);
  }
}

export interface ToolDeps {
  index: ClauseIndex;
  records: RecordSource;
  audits: AuditSource;
  planIssues: PlanIssuesSource;
  courses: CourseSource;
  guides: GuideSource;
}

export const SEARCH_LIMIT = 5;
export const GUIDE_LIMIT = 3;

const guideTexts = (guide: PublishedGuide): PublishedGuideText[] => Object.values(guide.texts).filter((t) => t !== undefined);

export function matchGuides(query: string, guides: readonly PublishedGuide[]): PublishedGuide[] {
  const asked = new Set(contentWords(query));
  const score = (guide: PublishedGuide) => [...new Set(guideTexts(guide).flatMap((t) => contentWords(`${t.title} ${t.keywords.join(' ')}`)))].filter((w) => asked.has(w)).length;
  return guides
    .map((guide) => ({ guide, score: score(guide) }))
    .filter((m) => m.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, GUIDE_LIMIT)
    .map((m) => m.guide);
}
const CHECK_FAILED: EngineResult<never> = { engine: 'unavailable', reason: 'check_failed' };
export const CONSENT_WITHDRAWN = { error: 'The student has withdrawn consent: their record is not available.', factIds: [] } as const;
const logger = new Logger('AdvisorTools');
const LONGEST_QUERY = 200;
const NEXT_COURSES_HINT = `For a question about which courses to take next, pick every fact "${PLANNED_TERM_PREFIX}<plan number>" (the server writes the courses that saved plan holds for its next term), or "${NO_PLAN_ID}" (the student has no saved plan).`;
const QUERY_ARGUMENTS = z.strictObject({ query: z.string().trim().min(1).max(LONGEST_QUERY) });

export function advisorTools(deps: ToolDeps, userId: string, consented: boolean, evidence: TurnEvidence, stillConsented: () => Promise<boolean>): ChatTool<any>[] {
  const checkFailed = (check: 'audit' | 'plan') => (error: unknown) => {
    logFailure(logger, `Advisor ${check} check failed`, error);
    return CHECK_FAILED;
  };
  const auditCheck = () => deps.audits.auditFor(userId).catch(checkFailed('audit'));
  const planCheck = () => deps.planIssues.issuesFor(userId).catch(checkFailed('plan'));
  const tool = <A>(name: string, description: string, schema: z.ZodType<A>, handler: (args: A) => Promise<unknown>): ChatTool<A> => ({ name, description, schema, handler });

  const tools: ChatTool<any>[] = [
    tool(
      'search_regulations',
      'Search the HCMUS training regulation (QĐ 1175/QĐ-KHTN) and the HCMUS student handbook 2024–2025 (scholarships, conduct scores, exams and re-marking, discipline, dormitory, tuition support, the academic calendar, offices) and return the best matching passages with their ids, labels, pages and exact Vietnamese text. Put the ids you want shown in "passageIds".',
      QUERY_ARGUMENTS,
      async ({ query }) => {
        const clauses = deps.index.search(query, SEARCH_LIMIT).hits.map((h) => h.clause);
        evidence.addClauses(clauses);
        return clauses.map((c) => ({ id: c.id, label: c.label, document: c.documentShortName, place: placeOf(c), pages: c.pages, text: c.text }));
      },
    ),
    tool(
      'get_course',
      'Look up one course of the HCMUS catalogue by its exact code (for example CSC10001): name, credits and the curricula and requirement groups that include it. Put the "factIds" you want shown in "engineFacts".',
      z.strictObject({ code: z.string().trim().regex(/^[A-Za-z]{2,4}\d{3,5}$/, 'a course code such as CSC10001') }),
      async ({ code }) => {
        const course = await deps.courses.find(code.toUpperCase());
        if (!course) return { found: false, code: code.toUpperCase(), factIds: [] };
        return { found: true, course, factIds: evidence.addFacts(courseFacts(course)) };
      },
    ),
    tool(
      'find_guide',
      'Find the OmniCourse step-by-step guides for a school task (paying tuition, registering for courses, viewing grades, portal accounts) and return the published ones that match, with their ids, titles and versions. Put the ids you want linked in "guideIds". An empty list means no checked guide covers the task yet.',
      QUERY_ARGUMENTS,
      async ({ query }) => {
        const guides = matchGuides(query, await deps.guides.published());
        evidence.addGuides(guides);
        return guides.map((g) => ({ id: g.id, texts: Object.fromEntries(Object.entries(g.texts).map(([lang, t]) => [lang, { title: t.title, version: t.version }])) }));
      },
    ),
  ];
  if (!consented) return tools;
  return [
    ...tools,
    tool(
      'get_my_audit',
      `The signed-in student's own pseudonymous record (program, cohort, courses with credits, results, grades and terms), a summary of the degree audit with the credit range the rules allow next term, and the rule engine's plan check (the first ${MAX_PLAN_ISSUES} plan issues and a count of the rest; the server adds each plan's counts beside the record facts you pick). Takes no arguments: it always reads the signed-in student. For a question about how many credits to register, pick the credit range fact. ${NEXT_COURSES_HINT} Put the "factIds" you want shown in "engineFacts".`,
      z.strictObject({}),
      async () => {
        if (!(await stillConsented())) return CONSENT_WITHDRAWN;
        const [record, audit, issues] = await Promise.all([deps.records.recordFor(userId), auditCheck(), planCheck()]);
        evidence.addFacts(planCountFacts(issues));
        return { record, audit, issues: citablePlanCheck(issues), factIds: evidence.addFacts([...auditFacts(record, audit), ...planFacts(issues)]) };
      },
    ),
    tool(
      'get_my_plan_issues',
      `The rule engine's violations for the signed-in student's plans (credit caps, prerequisites, offering terms, uncovered requirements; the first ${MAX_PLAN_ISSUES} plan issues and a count of the rest; the server adds each plan's counts beside the facts you pick) and a summary of the degree audit with the credit range the rules allow next term. Takes no arguments. The result numbers each plan, and the screen names it beside each fact; to point to a plan, put its fact in "engineFacts", and never write a plan number or name in the explanation. ${NEXT_COURSES_HINT} Put the "factIds" you want shown in "engineFacts".`,
      z.strictObject({}),
      async () => {
        if (!(await stillConsented())) return CONSENT_WITHDRAWN;
        const [audit, issues] = await Promise.all([auditCheck(), planCheck()]);
        evidence.addFacts(planCountFacts(issues));
        return { audit, issues: citablePlanCheck(issues), factIds: evidence.addFacts([...auditFacts(null, audit), ...planFacts(issues)]) };
      },
    ),
  ];
}
