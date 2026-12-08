import { describe, expect, it } from 'vitest';
import type { CurriculumRules } from '../curriculum/curriculum-rules.js';
import type { TranscriptEntry } from '../transcript/transcript-entry.js';
import { degreeAudit } from './audit.js';
import { graded, term, ungraded, zzCurriculum, zzGraduatingTranscript } from './testing/fixtures.js';
import type { Term } from '../terms/term.js';
import type { DegreeAudit, GroupCoverage } from './types.js';

const GRADUATION_GROUP = 'tn';
const THESIS = 'ZZT1';
const CAPSTONE_1 = 'ZZT2';
const CAPSTONE_2 = 'ZZT3';
const GRADUATION_OPTIONS = [[THESIS], [CAPSTONE_1, CAPSTONE_2]];
const CREDITS: Record<string, number> = { [THESIS]: 10, [CAPSTONE_1]: 5, [CAPSTONE_2]: 5 };
const WORK_TERM = term(2027, 2);
const NEXT_TERM = term(2027, 3);
const FAILING_GRADE = 3;
const CREDITS_BEFORE_GRADUATION = 28;
const PHYSICAL_EDUCATION_CREDITS = 2;

const withOptions = (): CurriculumRules =>
  zzCurriculum({ groups: zzCurriculum().groups.map((g) => (g.id === GRADUATION_GROUP ? { ...g, options: GRADUATION_OPTIONS } : g)) });

const beforeGraduation = (): TranscriptEntry[] => zzGraduatingTranscript().filter((e) => e.courseCode !== THESIS);
const passed = (...codes: string[]) => codes.map((code) => graded(code, CREDITS[code]!, 8, WORK_TERM));
const auditWith = (rules: CurriculumRules, ...extra: TranscriptEntry[]): DegreeAudit => degreeAudit(rules, [...beforeGraduation(), ...extra]);
const graduation = (audit: DegreeAudit): GroupCoverage => audit.groups.find((g) => g.id === GRADUATION_GROUP)!;

const subsets = <T>(items: readonly T[]): T[][] => items.reduce<T[][]>((all, item) => [...all, ...all.map((subset) => [...subset, item])], [[]]);

describe('a group with graduation options (#449, ADR 0022)', () => {
  it('is met by the thesis alone', () => {
    const audit = auditWith(withOptions(), ...passed(THESIS));
    expect(graduation(audit)).toMatchObject({ met: true, passedCredits: 10, remainingCredits: 0 });
    expect(graduation(audit).options).toEqual([
      { courseCodes: [THESIS], passed: true, started: true },
      { courseCodes: [CAPSTONE_1, CAPSTONE_2], passed: false, started: false },
    ]);
    expect(audit.graduation.status).toBe('done');
  });

  it('is met by both capstone courses', () => {
    const audit = auditWith(withOptions(), ...passed(CAPSTONE_1, CAPSTONE_2));
    expect(graduation(audit)).toMatchObject({ met: true, passedCredits: 10 });
    expect(graduation(audit).options.map((o) => o.passed)).toEqual([false, true]);
  });

  it('is not met by capstone 1 alone, which earns no credit toward the group or the totals', () => {
    const audit = auditWith(withOptions(), ...passed(CAPSTONE_1));
    expect(graduation(audit)).toMatchObject({ met: false, passedCredits: 0, remainingCredits: 10 });
    expect(graduation(audit).options[1]).toEqual({ courseCodes: [CAPSTONE_1, CAPSTONE_2], passed: false, started: true });
    expect([audit.credits.accumulated, audit.credits.towardTotal]).toEqual([CREDITS_BEFORE_GRADUATION + PHYSICAL_EDUCATION_CREDITS, CREDITS_BEFORE_GRADUATION]);
  });

  it('gives capstone 1 no credit and no grade while capstone 2 is in progress, and counts it as progress toward the option', () => {
    const audit = auditWith(withOptions(), ...passed(CAPSTONE_1), ungraded(CAPSTONE_2, 5, 'in_progress', NEXT_TERM));
    expect(graduation(audit)).toMatchObject({ met: false, passedCredits: 0, inProgressCredits: 10, remainingCredits: 0 });
    expect([audit.credits.towardTotal, audit.credits.inProgressTowardTotal]).toEqual([CREDITS_BEFORE_GRADUATION, 10]);
    expect(audit.gpa).toEqual(auditWith(withOptions()).gpa);
  });

  it('gives capstone 1 no credit and no grade when capstone 2 is failed', () => {
    const audit = auditWith(withOptions(), ...passed(CAPSTONE_1), graded(CAPSTONE_2, 5, FAILING_GRADE, NEXT_TERM));
    expect(graduation(audit)).toMatchObject({ met: false, passedCredits: 0, inProgressCredits: 0, remainingCredits: 10 });
    expect(graduation(audit).options[1]).toEqual({ courseCodes: [CAPSTONE_1, CAPSTONE_2], passed: false, started: true });
    expect(audit.credits.towardTotal).toBe(CREDITS_BEFORE_GRADUATION);
    expect(audit.gpa.gradedCredits).toBe(auditWith(withOptions()).gpa.gradedCredits);
  });

  it('counts 10 credits and both grades once capstone 2 passes', () => {
    const audit = auditWith(withOptions(), ...passed(CAPSTONE_1), graded(CAPSTONE_2, 5, 8, NEXT_TERM));
    expect(graduation(audit)).toMatchObject({ met: true, passedCredits: 10 });
    expect(audit.credits.towardTotal).toBe(CREDITS_BEFORE_GRADUATION + 10);
    expect(audit.gpa.gradedCredits).toBe(auditWith(withOptions()).gpa.gradedCredits + 10);
  });

  describe("capstone 1 in its own term's summary", () => {
    const CAPSTONE_2_GRADE = 6;
    const termOf = (audit: DegreeAudit, at: Term) => audit.terms.find((t) => t.term.year === at.year && t.term.number === at.number)!;
    const figures = (audit: DegreeAudit, at: Term) => {
      const summary = termOf(audit, at);
      return [summary.average, summary.passedCredits, summary.cumulativeTowardTotal];
    };

    it('holds its grade and credits in its own term once capstone 2 is passed', () => {
      const audit = auditWith(withOptions(), ...passed(CAPSTONE_1), graded(CAPSTONE_2, 5, CAPSTONE_2_GRADE, NEXT_TERM));
      expect(figures(audit, WORK_TERM)).toEqual([8, 5, CREDITS_BEFORE_GRADUATION + 5]);
      expect(figures(audit, NEXT_TERM)).toEqual([CAPSTONE_2_GRADE, 5, CREDITS_BEFORE_GRADUATION + 10]);
    });

    it('is in no term while capstone 2 is in progress', () => {
      const audit = auditWith(withOptions(), ...passed(CAPSTONE_1), ungraded(CAPSTONE_2, 5, 'in_progress', NEXT_TERM));
      expect(figures(audit, WORK_TERM)).toEqual([null, 0, CREDITS_BEFORE_GRADUATION]);
      expect(figures(audit, NEXT_TERM)).toEqual([null, 0, CREDITS_BEFORE_GRADUATION]);
    });

    it('is in no term of the audit as it stood before capstone 2 was passed', () => {
      const transcript = [...beforeGraduation(), ...passed(CAPSTONE_1), graded(CAPSTONE_2, 5, CAPSTONE_2_GRADE, NEXT_TERM)];
      expect(figures(degreeAudit(withOptions(), transcript, WORK_TERM), WORK_TERM)).toEqual([null, 0, CREDITS_BEFORE_GRADUATION]);
    });
  });

  it('is met by the thesis plus capstone 1, counting the thesis only', () => {
    const audit = auditWith(withOptions(), ...passed(THESIS, CAPSTONE_1));
    expect(graduation(audit)).toMatchObject({ met: true, passedCredits: 10 });
    expect(audit.credits.towardTotal).toBe(CREDITS_BEFORE_GRADUATION + 10);
  });

  it('counts all 20 credits when both options are taken', () => {
    const audit = auditWith(withOptions(), ...passed(THESIS, CAPSTONE_1, CAPSTONE_2));
    expect(graduation(audit)).toMatchObject({ met: true, passedCredits: 20 });
    expect(graduation(audit).options.map((o) => o.passed)).toEqual([true, true]);
    expect(audit.credits.towardTotal).toBe(CREDITS_BEFORE_GRADUATION + 20);
  });

  it('leaves a group without options as it was: capstone 1 alone counts its credits', () => {
    const audit = auditWith(zzCurriculum(), ...passed(CAPSTONE_1));
    expect(graduation(audit)).toMatchObject({ met: false, passedCredits: 5, remainingCredits: 5, options: [] });
    expect(audit.credits.towardTotal).toBe(CREDITS_BEFORE_GRADUATION + 5);
  });

  it.each(subsets([THESIS, CAPSTONE_1, CAPSTONE_2]))('meets the group with options exactly when the credit minimum alone did, for %j', (...taken) => {
    const met = (rules: CurriculumRules) => graduation(auditWith(rules, ...passed(...taken))).met;
    expect(met(withOptions())).toBe(met(zzCurriculum()));
  });

  it.each([[], [THESIS], [CAPSTONE_1, CAPSTONE_2], [THESIS, CAPSTONE_1, CAPSTONE_2]])('counts the same credits as the credit minimum alone when no option is left incomplete, for %j', (...taken) => {
    const counted = (rules: CurriculumRules) => {
      const audit = auditWith(rules, ...passed(...taken));
      return [graduation(audit).passedCredits, audit.credits.towardTotal, audit.gpa];
    };
    expect(counted(withOptions())).toEqual(counted(zzCurriculum()));
  });
});
