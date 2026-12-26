import { Injectable } from '@nestjs/common';
import { conflict } from '../common/api-errors.js';
import { Clock } from '../config/clock.js';
import { vietnamDate } from '../config/time.js';
import type { CurriculumRules } from '../curriculum/curriculum-rules.js';
import { CurriculumRulesReader } from '../curriculum/curriculum-rules.reader.js';
import { CurriculumService } from '../curriculum/curriculum.service.js';
import { OnboardingService } from '../onboarding/onboarding.service.js';
import { currentTerm, nextTerm, type Term } from '../terms/term.js';
import type { TranscriptEntry } from '../transcript/transcript-entry.js';
import { TranscriptService } from '../transcript/transcript.service.js';
import { degreeAudit } from './audit.js';
import { type TermLoadRange, termLoadRange } from './credit-caps.js';
import { checkPlan, courseCodesOf } from './plan-issues.js';
import { curriculumStanding } from './standing.js';
import type { AuditOutcome, BoardTerm, CurriculumStanding, PlanIssuesReport, PlanUnderCheck } from './types.js';

type StudentRulesOutcome = Exclude<AuditOutcome, { status: 'ok' }> | { status: 'ok'; rules: CurriculumRules; transcript: TranscriptEntry[] };

export type PlanningOutcome = Exclude<AuditOutcome, { status: 'ok' }> | { status: 'ok'; rules: CurriculumRules; transcript: TranscriptEntry[]; currentTerm: Term };

export const rulesUnavailable = (outcome: Exclude<AuditOutcome, { status: 'ok' }>) =>
  outcome.status === 'onboarding_required'
    ? conflict(outcome.status, 'Finish onboarding to choose a program and cohort first')
    : conflict(outcome.status, `No curriculum for ${outcome.programCode} cohort ${outcome.cohortYear}`);

@Injectable()
export class RulesService {
  constructor(
    private readonly curriculum: CurriculumRulesReader,
    private readonly transcript: TranscriptService,
    private readonly onboarding: OnboardingService,
    private readonly catalog: CurriculumService,
    private readonly clock: Clock,
  ) {}

  async auditFor(userId: string, asOf: Term | null = null, unsavedTranscript?: TranscriptEntry[]): Promise<AuditOutcome> {
    const outcome = await this.studentRules(userId);
    return outcome.status === 'ok' ? { status: 'ok', audit: degreeAudit(outcome.rules, unsavedTranscript ?? outcome.transcript, asOf) } : outcome;
  }

  async planningFor(userId: string): Promise<PlanningOutcome> {
    const outcome = await this.studentRules(userId);
    return outcome.status === 'ok' ? { ...outcome, currentTerm: this.currentTerm() } : outcome;
  }

  async nextTermLoadFor(userId: string): Promise<TermLoadRange | null> {
    const outcome = await this.planningFor(userId);
    return outcome.status === 'ok' ? termLoadRange(outcome.rules, nextTerm(outcome.currentTerm)) : null;
  }

  private async studentRules(userId: string): Promise<StudentRulesOutcome> {
    const cohort = await this.onboarding.cohortOf(userId);
    if (!cohort) return { status: 'onboarding_required' };
    const curriculumId = await this.catalog.findCurriculumId(cohort.programCode, cohort.cohortYear);
    const [rules, transcript] = await Promise.all([curriculumId === null ? null : this.curriculum.rulesFor(curriculumId), this.transcript.rowsFor(userId)]);
    if (!rules) return { status: 'curriculum_not_found', ...cohort };
    return { status: 'ok', rules, transcript };
  }

  private currentTerm(): Term {
    return currentTerm(vietnamDate(this.clock.now()));
  }

  async standingFor(userId: string, programCode: string, cohortYear: number): Promise<CurriculumStanding | null> {
    const curriculumId = await this.catalog.findCurriculumId(programCode, cohortYear);
    if (curriculumId === null) return null;
    const [rules, entries] = await Promise.all([this.curriculum.rulesFor(curriculumId), this.transcript.rowsFor(userId)]);
    if (!rules) return null;
    return { courses: curriculumStanding(rules, entries) };
  }

  async issuesFor(plan: PlanUnderCheck, userId: string | null): Promise<PlanIssuesReport> {
    const [report] = await this.issuesForBoards(plan, [plan.terms], userId);
    return report!;
  }

  async issuesForBoards(plan: PlanUnderCheck, boards: readonly (readonly BoardTerm[])[], userId: string | null): Promise<PlanIssuesReport[]> {
    const [rules, transcript, catalog] = await Promise.all([
      this.curriculum.rulesFor(plan.curriculum.id),
      userId === null ? [] : this.transcript.rowsFor(userId),
      this.catalog.catalogCourses(boards.flatMap(courseCodesOf)),
    ]);
    if (!rules) throw new Error(`The curriculum of plan ${plan.id} is missing`);
    const now = this.currentTerm();
    const catalogCredits = new Map([...catalog].map(([code, course]) => [code, course.credits]));
    return boards.map((terms) => checkPlan({ planId: plan.id, rules, transcript, terms, catalogCredits, currentTerm: now }));
  }
}
