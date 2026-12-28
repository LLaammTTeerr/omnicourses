import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { Clock } from '../config/clock.js';
import type { CurriculumRulesReader } from '../curriculum/curriculum-rules.reader.js';
import type { CurriculumService } from '../curriculum/curriculum.service.js';
import type { OnboardingService, StudentCohort } from '../onboarding/onboarding.service.js';
import type { PlanDto } from '../plans/plans.dto.js';
import type { TranscriptService } from '../transcript/transcript.service.js';
import { RulesService, rulesUnavailable } from './rules.service.js';
import { zzCurriculum, zzGraduatingTranscript } from './testing/fixtures.js';

const ANSWERS: StudentCohort = { programCode: 'ZZPROG', cohortYear: 2024 };
const DURING_TERM_2026_1 = new Date('2026-11-29T05:00:00Z');
const TERM_2_2026_STARTS_IN_VIETNAM = new Date('2027-01-03T17:00:00Z');
const UTC_ONE_MINUTE_EARLIER = new Date('2027-01-03T16:59:00Z');

const curriculumId = (programCode: string, cohortYear: number) => `${programCode}-${cohortYear}`;

function service(
  cohort: StudentCohort | null,
  curricula: Record<string, ReturnType<typeof zzCurriculum>> = { 'ZZPROG-2024': zzCurriculum({ prerequisites: new Map([['ZZB1', ['ZZX9']]]) }) },
  now: Date = DURING_TERM_2026_1,
  rulesById: Record<string, ReturnType<typeof zzCurriculum>> = curricula,
) {
  const reads: string[] = [];
  const transcriptReads: string[] = [];
  const reader = { rulesFor: async (id: string) => (reads.push(`rules:${id}`), rulesById[id] ?? null) } as unknown as CurriculumRulesReader;
  const transcript = { rowsFor: async (userId: string) => (transcriptReads.push(userId), zzGraduatingTranscript()) } as unknown as TranscriptService;
  const onboarding = { cohortOf: async () => cohort } as unknown as OnboardingService;
  const catalog = {
    findCurriculumId: async (p: string, c: number) => (reads.push(`${p}/${c}`), curricula[curriculumId(p, c)] ? curriculumId(p, c) : null),
    catalogCourses: async (codes: string[]) => (reads.push(`catalog:${codes.join(',')}`), new Map([['ZZX9', { nameVi: 'Học phần ZZX9', nameEn: null, credits: 3 }]])),
  } as unknown as CurriculumService;
  return { rules: new RulesService(reader, transcript, onboarding, catalog, { now: () => now } as Clock), reads, transcriptReads };
}

describe('RulesService.nextTermLoadFor (ADR 0012, #749)', () => {
  it('gives the credit range of the term after the current one, for the student’s training type and cohort', async () => {
    expect(await service(ANSWERS).rules.nextTermLoadFor('u')).toEqual({
      term: { year: 2026, number: 2 },
      min: 9,
      max: 22,
      minimumCitation: 'CV 1856/KHTN-ĐT, QĐ 3087/QĐ-KHTN Điều 7.6.a',
      maximumCitation: 'QĐ 1175/QĐ-KHTN Điều 7.2',
    });
  });

  it('gives none before onboarding, or for a curriculum with no training type recorded', async () => {
    expect(await service(null).rules.nextTermLoadFor('u')).toBeNull();
    expect(await service(ANSWERS, { 'ZZPROG-2024': zzCurriculum({ trainingType: null }) }).rules.nextTermLoadFor('u')).toBeNull();
  });
});

describe('RulesService.auditFor', () => {
  it('audits the transcript against the onboarding program and cohort', async () => {
    const { rules, reads } = service(ANSWERS);
    const outcome = await rules.auditFor('user-1');
    expect(reads).toEqual(['ZZPROG/2024', 'rules:ZZPROG-2024']);
    expect(outcome.status).toBe('ok');
    expect(outcome.status === 'ok' && outcome.audit.graduation.status).toBe('done');
  });

  it('audits the transcript as it stood at the end of a term when asked', async () => {
    const outcome = await service(ANSWERS).rules.auditFor('user-1', { year: 2024, number: 2 });
    expect(outcome.status === 'ok' && [outcome.audit.asOfTerm, outcome.audit.terms.map((t) => t.term)]).toEqual([
      { year: 2024, number: 2 },
      [
        { year: 2024, number: 1 },
        { year: 2024, number: 2 },
      ],
    ]);
  });

  it('audits the rows it is given instead of the saved transcript', async () => {
    const [first] = zzGraduatingTranscript();
    const outcome = await service(ANSWERS).rules.auditFor('user-1', null, [first!]);
    expect(outcome.status === 'ok' && outcome.audit.terms.flatMap((t) => t.attempts.map((a) => a.code))).toEqual([first!.courseCode]);
  });

  it('asks for onboarding while onboarding names no program and cohort', async () => {
    expect(await service(null).rules.auditFor('u')).toEqual({ status: 'onboarding_required' });
  });

  it('says when the program and cohort have no curriculum', async () => {
    expect(await service({ ...ANSWERS, cohortYear: 2030 }).rules.auditFor('u')).toEqual({ status: 'curriculum_not_found', programCode: 'ZZPROG', cohortYear: 2030 });
  });

  it('reads no rules when the program and cohort have no curriculum', async () => {
    const { rules, reads } = service({ ...ANSWERS, cohortYear: 2030 });
    await rules.auditFor('u');
    expect(reads).toEqual(['ZZPROG/2030']);
  });
});

describe('rulesUnavailable', () => {
  it('answers 409 with the outcome as its code, for onboarding and for a missing curriculum', () => {
    const codeOf = (error: ReturnType<typeof rulesUnavailable>) => [error.getStatus(), (error.getResponse() as { code: string }).code];
    expect(codeOf(rulesUnavailable({ status: 'onboarding_required' }))).toEqual([409, 'onboarding_required']);
    expect(codeOf(rulesUnavailable({ status: 'curriculum_not_found', ...ANSWERS }))).toEqual([409, 'curriculum_not_found']);
  });
});

describe('RulesService.planningFor', () => {
  it('gives the planner the curriculum, the transcript and the current term in Vietnam', async () => {
    const outcome = await service(ANSWERS, undefined, TERM_2_2026_STARTS_IN_VIETNAM).rules.planningFor('user-1');
    expect(outcome.status === 'ok' && [outcome.rules.curriculumCode, outcome.transcript.length, outcome.currentTerm]).toEqual(['ZZPROG2024', zzGraduatingTranscript().length, { year: 2026, number: 2 }]);
  });

  it('answers as the audit does without onboarding or a curriculum', async () => {
    expect(await service(null).rules.planningFor('u')).toEqual({ status: 'onboarding_required' });
    expect(await service({ ...ANSWERS, cohortYear: 2030 }).rules.planningFor('u')).toEqual({ status: 'curriculum_not_found', programCode: 'ZZPROG', cohortYear: 2030 });
  });
});

const plan = (programCode: string, cohortYear: number): PlanDto => ({
  id: 'plan-1',
  name: 'Main plan',
  curriculum: { id: curriculumId(programCode, cohortYear), code: `${programCode}${cohortYear}`, programCode, cohortYear },
  createdAt: new Date(0),
  updatedAt: new Date(0),
  terms: [{ term: { year: 2026, number: 1 }, placements: [{ kind: 'course', courseCode: 'ZZB1', requirementGroupId: null, credits: null }, { kind: 'course', courseCode: 'ZZX9', requirementGroupId: null, credits: null }] }],
});

describe('RulesService.standingFor', () => {
  it('stands the transcript against the curriculum of the asked program and cohort', async () => {
    const { rules, reads, transcriptReads } = service(ANSWERS);
    const standing = await rules.standingFor('user-1', 'ZZPROG', 2024);
    expect(standing?.courses.length).toBeGreaterThan(0);
    expect(reads).toEqual(['ZZPROG/2024', 'rules:ZZPROG-2024']);
    expect(transcriptReads).toEqual(['user-1']);
  });

  it('is null, and reads no transcript, when no curriculum has this program and cohort', async () => {
    const { rules, transcriptReads } = service(ANSWERS);
    await expect(rules.standingFor('user-1', 'ZZPROG', 1900)).resolves.toBeNull();
    expect(transcriptReads).toEqual([]);
  });

  it('is null when the curriculum has no rules', async () => {
    const { rules } = service(ANSWERS, { 'ZZPROG-2024': null as never });
    await expect(rules.standingFor('user-1', 'ZZPROG', 2024)).resolves.toBeNull();
  });

  it('is null when the curriculum is found but its rules are not', async () => {
    const { rules } = service(ANSWERS, undefined, undefined, {});
    await expect(rules.standingFor('user-1', 'ZZPROG', 2024)).resolves.toBeNull();
  });
});

describe('RulesService.issuesFor', () => {
  it("checks the plan against the plan's own curriculum, not the onboarding one, with the student's transcript", async () => {
    const { rules, reads } = service({ programCode: 'OTHER', cohortYear: 2030 });
    const report = await rules.issuesFor(plan('ZZPROG', 2024), 'user-1');
    expect(reads.sort()).toEqual(['catalog:ZZB1,ZZX9', 'rules:ZZPROG-2024']);
    expect(report.planId).toBe('plan-1');
    expect(report.terms).toEqual([{ term: { year: 2026, number: 1 }, kind: 'main', credits: 7, caps: { min: 9, max: 22 } }]);
    expect(report.issues.map((i) => `${i.code}:${i.courseCode}`)).toEqual([
      'load_below_minimum:null',
      'already_passed:ZZB1',
      'prerequisite_not_met:ZZB1',
      'offering_terms_not_recorded:ZZB1',
      'not_in_curriculum:ZZX9',
      'prerequisites_not_recorded:ZZX9',
      'offering_terms_not_recorded:ZZX9',
    ]);
    expect(report.coverage.graduation).toBe('done');
  });

  it('takes the current term from the clock in Vietnam time, and flags a placement in a term that is over (decision R1, #240 and #308)', async () => {
    const pastFlags = async (now: Date) =>
      (await service(ANSWERS, undefined, now).rules.issuesFor(plan('ZZPROG', 2024), 'user-1')).issues.filter((i) => i.code === 'past_term_no_attempt').map((i) => i.courseCode);
    expect(await pastFlags(UTC_ONE_MINUTE_EARLIER)).toEqual([]);
    expect(await pastFlags(TERM_2_2026_STARTS_IN_VIETNAM)).toEqual(['ZZB1', 'ZZX9']);
  });

  it('fails loudly when the plan’s curriculum is gone, which ON DELETE RESTRICT forbids', async () => {
    await expect(service(ANSWERS).rules.issuesFor(plan('ZZPROG', 2031), 'user-1')).rejects.toThrow('The curriculum of plan plan-1 is missing');
  });
});

describe('RulesService.issuesFor without a student', () => {
  const TRANSCRIPT_CODES = ['prerequisite_not_met', 'already_passed', 'already_in_progress', 'requirement_not_covered', 'past_term_no_attempt', 'not_directly_after', 'registration_credits_below_minimum'];

  it('checks the plan against its own curriculum and never reads a transcript', async () => {
    const { rules, reads, transcriptReads } = service({ programCode: 'OTHER', cohortYear: 2030 });
    const report = await rules.issuesFor(plan('ZZPROG', 2024), null);
    expect(transcriptReads).toEqual([]);
    expect(reads.sort()).toEqual(['catalog:ZZB1,ZZX9', 'rules:ZZPROG-2024']);
    expect(report.planId).toBe('plan-1');
    expect(report.terms).toEqual([{ term: { year: 2026, number: 1 }, kind: 'main', credits: 7, caps: { min: 9, max: 22 } }]);
    expect(report.issues.map((i) => i.code)).not.toContain('already_passed');
    expect(report.coverage.graduation).toBe('not_yet');
  });

  it('agrees with the check that reads the transcript on everything the transcript does not decide', async () => {
    const withTranscript = service(ANSWERS);
    const own = await withTranscript.rules.issuesFor(plan('ZZPROG', 2024), 'user-1');
    expect(withTranscript.transcriptReads).toEqual(['user-1']);
    const alone = await service(ANSWERS).rules.issuesFor(plan('ZZPROG', 2024), null);
    const planOnly = (r: typeof own) => r.issues.filter((i) => !TRANSCRIPT_CODES.includes(i.code));
    expect(planOnly(alone)).toEqual(planOnly(own));
    expect(planOnly(own).map((i) => `${i.code}:${i.courseCode}`)).toEqual([
      'load_below_minimum:null',
      'offering_terms_not_recorded:ZZB1',
      'not_in_curriculum:ZZX9',
      'prerequisites_not_recorded:ZZX9',
      'offering_terms_not_recorded:ZZX9',
    ]);
    expect(alone.terms).toEqual(own.terms);
    expect(alone.trainingType).toBe(own.trainingType);
    expect(alone.issues).not.toEqual(own.issues);
    expect(alone.coverage).not.toEqual(own.coverage);
  });

  it('fails loudly when the plan’s curriculum is gone', async () => {
    await expect(service(ANSWERS).rules.issuesFor(plan('ZZPROG', 2031), null)).rejects.toThrow('The curriculum of plan plan-1 is missing');
  });
});

describe('the rule engine library', () => {
  const PURE_IMPORTS = ['../common/collections.js', '../curriculum/curriculum-rules.js', '../terms/term.js', '../transcript/transcript-entry.js'];
  const LOADERS = ['rules.module.ts', 'rules.service.ts'];
  const LOADER_PATHS = LOADERS.map((f) => join(__dirname, f));
  const importedSources = (path: string) =>
    [...readFileSync(path, 'utf8').matchAll(/^(?:import|export) [^;]*? from '([^']+)';|^import '([^']+)';|\bimport\(\s*'([^']+)'\s*\)/gms)].map((m) => (m[1] ?? m[2] ?? m[3])!);
  const sourcePath = (from: string, source: string) => resolve(dirname(from), source.replace(/\.js$/, '.ts'));

  it('imports no framework, database or HTTP code, not even as a type', () => {
    const files = readdirSync(__dirname).filter((f) => f.endsWith('.ts') && !f.endsWith('.spec.ts') && !LOADERS.includes(f));
    expect(files.length).toBeGreaterThan(0);
    for (const f of files) {
      for (const source of importedSources(join(__dirname, f))) {
        const inEngine = source.startsWith('./') && !LOADER_PATHS.includes(sourcePath(join(__dirname, f), source));
        expect(inEngine || PURE_IMPORTS.includes(source), `${f} imports ${source}`).toBe(true);
      }
    }
    const seen = new Set<string>();
    const pending = PURE_IMPORTS.map((source) => sourcePath(join(__dirname, 'index.ts'), source));
    while (pending.length) {
      const path = pending.pop()!;
      if (seen.has(path)) continue;
      seen.add(path);
      for (const source of importedSources(path)) {
        const next = sourcePath(path, source);
        expect(source.startsWith('.') && !LOADER_PATHS.includes(next), `${path} imports ${source}`).toBe(true);
        pending.push(next);
      }
    }
  });
});
