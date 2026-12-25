import { describe, expect, it } from 'vitest';
import type { CurriculumRules } from '../curriculum/curriculum-rules.js';
import type { TranscriptEntry } from '../transcript/transcript-entry.js';
import { degreeAudit } from './audit.js';
import { stillNeeded } from './coverage.js';
import { course, graded, group, term, ungraded, zzCurriculum, zzGraduatingTranscript } from './testing/fixtures.js';
import type { Term } from '../terms/term.js';
import type { CourseCoverage, DegreeAudit, GroupCoverage } from './types.js';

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

  it('is not met by a course outside every option, though it reaches the credits', () => {
    const OUTSIDE_OPTIONS = 'ZZT4';
    const rules = zzCurriculum({
      groups: withOptions().groups.map((g) => (g.id === GRADUATION_GROUP ? { ...g, courses: [...g.courses, course(OUTSIDE_OPTIONS, CREDITS[THESIS]!)] } : g)),
    });
    const audit = auditWith(rules, graded(OUTSIDE_OPTIONS, CREDITS[THESIS]!, 8, WORK_TERM));
    expect(graduation(audit)).toMatchObject({ met: false, passedCredits: 10 });
    expect(audit.graduation.unmet.map((c) => c.id)).toContain(`group:${GRADUATION_GROUP}`);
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

describe('what a group still needs', () => {
  const withState = (courses: CourseCoverage[]) => courses.map(({ code, status }) => `${code} ${status}`);
  const ALGEBRA = [course('ZZM1', 4), course('ZZM2', 4), course('ZZM3', 4)];
  const needs = (kind: GroupCoverage['kind'], ...transcript: TranscriptEntry[]) => {
    const rules = zzCurriculum({ groups: [group('math', kind, 12, ALGEBRA)] });
    const { courses, options } = stillNeeded(degreeAudit(rules, transcript).groups[0]!);
    return { courses: withState(courses), options };
  };
  const optionsLeft = (...extra: TranscriptEntry[]) => stillNeeded(graduation(auditWith(withOptions(), ...extra))).options.map(withState);

  it('is every course of a compulsory group that is not passed, with its state', () => {
    expect(needs('compulsory', graded('ZZM1', 4, 8), graded('ZZM2', 4, FAILING_GRADE), ungraded('ZZM3', 4, 'in_progress', NEXT_TERM))).toEqual({ courses: ['ZZM2 failed', 'ZZM3 in_progress'], options: [] });
  });

  it('is nothing once a group is met, and no single course while an elective group is short of credits', () => {
    expect(needs('compulsory', ...ALGEBRA.map(({ code }) => graded(code, 4, 8)))).toEqual({ courses: [], options: [] });
    expect(needs('elective', graded('ZZM1', 4, 8))).toEqual({ courses: [], options: [] });
  });

  it('is the rest of each graduation option, with the state of its courses, until one is passed', () => {
    expect(optionsLeft(...passed(CAPSTONE_1))).toEqual([['ZZT1 not_taken'], ['ZZT3 not_taken']]);
    expect(optionsLeft(ungraded(THESIS, 10, 'in_progress', NEXT_TERM))).toEqual([['ZZT1 in_progress'], ['ZZT2 not_taken', 'ZZT3 not_taken']]);
    expect(optionsLeft(...passed(THESIS))).toEqual([]);
  });
});

describe('a course in two graduation options (ADR 0022)', () => {
  const SHARED = 'ZZO1';
  const FIRST_PARTNER = 'ZZO2';
  const SECOND_PARTNER = 'ZZO3';
  const OPTION_COURSE_CREDITS = 2;
  const rules = zzCurriculum({
    groups: [{ ...group('o', 'elective', 4, [SHARED, FIRST_PARTNER, SECOND_PARTNER].map((code) => course(code, OPTION_COURSE_CREDITS))), options: [[SHARED, FIRST_PARTNER], [SHARED, SECOND_PARTNER]] }],
    combinedMinimums: [],
    totalCreditsMin: null,
  });
  const optionGroup = (audit: DegreeAudit): GroupCoverage => audit.groups.find((g) => g.id === 'o')!;

  it('earns its credits through either option it belongs to, though the other is not passed', () => {
    const audit = degreeAudit(rules, [graded(SHARED, OPTION_COURSE_CREDITS, 8), graded(FIRST_PARTNER, OPTION_COURSE_CREDITS, 8)]);
    expect(optionGroup(audit)).toMatchObject({ passedCredits: 4, met: true });
    expect(audit.credits.towardTotal).toBe(4);
  });

  it('counts its credits as in progress while the partner of either option is in progress', () => {
    const audit = degreeAudit(rules, [graded(SHARED, OPTION_COURSE_CREDITS, 8), ungraded(FIRST_PARTNER, OPTION_COURSE_CREDITS, 'in_progress', term(2024, 2))]);
    expect(optionGroup(audit)).toMatchObject({ passedCredits: 0, inProgressCredits: 4 });
  });
});

describe('requirement coverage (ADR 0013)', () => {
  const withGroups = (groups: CurriculumRules['groups']): CurriculumRules => zzCurriculum({ groups, combinedMinimums: [], totalCreditsMin: null });
  const groupOf = (audit: DegreeAudit, id: string): GroupCoverage => audit.groups.find((g) => g.id === id)!;
  const named = (name: string, g: CurriculumRules['groups'][number]) => ({ ...g, name });

  describe('a course listed in several groups counts in one: a compulsory group first, then by name, then by id', () => {
    it('counts it in the compulsory group though the curriculum lists the elective one first', () => {
      const audit = degreeAudit(withGroups([group('e', 'elective', 4, [course('ZZS1', 4)]), group('k', 'compulsory', 4, [course('ZZS1', 4)])]), [graded('ZZS1', 4, 8)]);
      expect(groupOf(audit, 'k').passedCredits).toBe(4);
      expect(groupOf(audit, 'e')).toMatchObject({ passedCredits: 0, courses: [expect.objectContaining({ status: 'counted_in_other_group', countedInGroupId: 'k' })] });
    });

    it('counts it in the group whose name comes first between two of one kind, whatever the curriculum order', () => {
      const rules = withGroups([named('Zeta', group('a', 'elective', 4, [course('ZZS1', 4)])), named('Alpha', group('b', 'elective', 4, [course('ZZS1', 4)]))]);
      expect(groupOf(degreeAudit(rules, [graded('ZZS1', 4, 8)]), 'b').passedCredits).toBe(4);
    });

    it('counts it in the group with the lower id between two of one kind and one name', () => {
      const rules = withGroups([named('Same', group('q', 'elective', 4, [course('ZZS1', 4)])), named('Same', group('p', 'elective', 4, [course('ZZS1', 4)]))]);
      expect(groupOf(degreeAudit(rules, [graded('ZZS1', 4, 8)]), 'p').passedCredits).toBe(4);
    });
  });

  describe('overflow', () => {
    it('subtracts the overflow in from the remaining credits of the target group', () => {
      const rules = withGroups([group('src', 'elective', 4, [course('ZZS1', 4), course('ZZS2', 4)], 'dst'), group('dst', 'elective', 10, [course('ZZD1', 2)])]);
      const audit = degreeAudit(rules, [graded('ZZS1', 4, 8), graded('ZZS2', 4, 8), graded('ZZD1', 2, 8)]);
      expect(groupOf(audit, 'dst')).toMatchObject({ overflowInCredits: 4, remainingCredits: 4, met: false });
    });

    it('sends nothing from a group with no minimum of its own, which has no excess', () => {
      const rules = withGroups([group('src', 'elective', null, [course('ZZS1', 4)], 'dst'), group('dst', 'elective', 4, [course('ZZD1', 4)])]);
      const audit = degreeAudit(rules, [graded('ZZS1', 4, 8)]);
      expect(groupOf(audit, 'dst')).toMatchObject({ overflowInCredits: 0, met: false });
      expect(groupOf(audit, 'src').overflowOutCredits).toBe(0);
    });

    it('ignores a group that names itself as its overflow target', () => {
      const audit = degreeAudit(withGroups([group('self', 'elective', 4, [course('ZZS1', 4), course('ZZS2', 4)], 'self')]), [graded('ZZS1', 4, 8), graded('ZZS2', 4, 8)]);
      expect(groupOf(audit, 'self')).toMatchObject({ passedCredits: 8, overflowInCredits: 0, overflowOutCredits: 0 });
    });
  });

  it('adds the in-progress credits of its groups to a combined minimum, and subtracts them from what remains', () => {
    const audit = degreeAudit(zzCurriculum(), [ungraded('ZZB1', 4, 'in_progress')]);
    expect(audit.combinedMinimums).toEqual([
      { id: 'bc', name: 'B + C', creditsMin: 12, officialNotes: null, groupIds: ['b', 'c'], credits: 0, inProgressCredits: 4, remainingCredits: 8, met: false },
    ]);
  });
});
