import { Injectable } from '@nestjs/common';
import { CurriculumService } from '../curriculum/curriculum.service.js';
import { GuidesService } from '../guides/guides.service.js';
import { OnboardingService } from '../onboarding/onboarding.service.js';
import { PlansService } from '../plans/plans.service.js';
import { stillNeeded } from '../rules/coverage.js';
import { placedIssueCounts, requirementsShort } from '../rules/plan-issues.js';
import { RulesService } from '../rules/rules.service.js';
import type { CourseCoverage, DegreeAudit, PlanIssue, PlanIssuesReport } from '../rules/types.js';
import { TranscriptService } from '../transcript/transcript.service.js';
import { type AdvisorRecord, AuditSource, CourseSource, type EngineResult, GuideSource, PlanIssuesSource, type PublishedGuide, RecordSource } from './advisor-sources.js';
import { planIssueReading } from './engine-facts.js';

@Injectable()
export class StudentRecordSource extends RecordSource {
  constructor(
    private readonly onboarding: OnboardingService,
    private readonly transcript: TranscriptService,
  ) {
    super();
  }

  async recordFor(userId: string): Promise<AdvisorRecord> {
    const [answers, rows] = await Promise.all([this.onboarding.answersFor(userId), this.transcript.rowsFor(userId)]);
    return {
      program: answers.program,
      cohort: answers.cohort,
      courses: rows.map((r) => ({ code: r.courseCode, credits: r.credits, result: r.result, grade: r.grade, term: r.term })),
    };
  }
}

@Injectable()
export class CatalogCourseSource extends CourseSource {
  constructor(private readonly curriculum: CurriculumService) {
    super();
  }

  find(code: string): Promise<unknown | null> {
    return this.curriculum.findCourse(code);
  }

  async inCatalogue(codes: readonly string[]): Promise<ReadonlySet<string>> {
    return new Set((await this.curriculum.catalogCourses(codes)).keys());
  }
}

@Injectable()
export class PublishedGuideSource extends GuideSource {
  constructor(private readonly guides: GuidesService) {
    super();
  }

  async published(): Promise<PublishedGuide[]> {
    return (await this.guides.list()).map(({ id, texts }) => ({
      id,
      texts: Object.fromEntries(Object.entries(texts).map(([lang, t]) => [lang, { title: t.title, keywords: t.keywords, version: t.version, outOfDate: t.outOfDate }])),
    }));
  }
}

const neededCourse = ({ code, status }: CourseCoverage) => ({ code, inProgress: status === 'in_progress' });

export function auditSummary(audit: DegreeAudit) {
  return {
    programCode: audit.programCode,
    cohortYear: audit.cohortYear,
    asOfTerm: audit.asOfTerm,
    credits: audit.credits,
    gpa: audit.gpa,
    graduation: audit.graduation,
    groups: audit.groups.map((g) => {
      const needed = stillNeeded(g);
      return {
        id: g.id,
        name: g.name,
        kind: g.kind,
        requiredCredits: g.requiredCredits,
        passedCredits: g.passedCredits,
        inProgressCredits: g.inProgressCredits,
        remainingCredits: g.remainingCredits,
        met: g.met,
        missingCourses: needed.courses.map(neededCourse),
        missingOptions: needed.options.map((courses) => courses.map(neededCourse)),
      };
    }),
    combinedMinimums: audit.combinedMinimums.map((m) => ({
      id: m.id,
      name: m.name,
      creditsMin: m.creditsMin,
      credits: m.credits,
      inProgressCredits: m.inProgressCredits,
      remainingCredits: m.remainingCredits,
      met: m.met,
    })),
    unmatchedCourseCodes: audit.unmatchedCourses.map((c) => c.code),
    registration: audit.registration,
  };
}

@Injectable()
export class DegreeAuditSource extends AuditSource {
  constructor(private readonly rules: RulesService) {
    super();
  }

  async auditFor(userId: string): Promise<EngineResult<unknown>> {
    const [outcome, nextTermLoad] = await Promise.all([this.rules.auditFor(userId), this.rules.nextTermLoadFor(userId)]);
    return outcome.status === 'ok' ? { engine: 'available', result: { ...auditSummary(outcome.audit), nextTermLoad } } : { engine: 'unavailable', reason: outcome.status };
  }
}

const requirementName = ({ coverage }: PlanIssuesReport, issue: PlanIssue): string | null =>
  coverage.groups.find((g) => g.id === issue.requirementGroupId)?.name ?? coverage.combinedMinimums.find((m) => m.id === issue.combinedMinimumId)?.name ?? null;

@Injectable()
export class PlanCheckSource extends PlanIssuesSource {
  constructor(
    private readonly plans: PlansService,
    private readonly rules: RulesService,
  ) {
    super();
  }

  async issuesFor(userId: string): Promise<EngineResult<unknown>> {
    const listed = await this.plans.list(userId);
    const reports = await Promise.all(listed.map(async ({ id }) => this.rules.issuesFor(await this.plans.get(userId, id), userId)));
    const distinct = new Map<string, PlanIssue & { requirementName: string | null; plans: number[] }>();
    reports.forEach((report, index) => {
      for (const issue of report.issues) {
        const named = { ...issue, requirementName: requirementName(report, issue) };
        const key = planIssueReading(named);
        const seen = distinct.get(key);
        if (!seen) distinct.set(key, { ...named, plans: [index + 1] });
        else if (!seen.plans.includes(index + 1)) seen.plans.push(index + 1);
      }
    });
    const plans = listed.map(({ id }, index) => {
      const { issues } = reports[index]!;
      return { number: index + 1, planId: id, counts: placedIssueCounts(issues), requirementsShort: requirementsShort(issues) };
    });
    return { engine: 'available', result: { plans, issues: [...distinct.values()] } };
  }
}
