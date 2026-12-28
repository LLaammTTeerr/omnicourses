import { describe, expect, it, vi } from 'vitest';
import type { CurriculumRules } from '../curriculum/curriculum-rules.js';
import type { Term } from '../terms/term.js';
import type { TranscriptEntry } from '../transcript/transcript-entry.js';
import { degreeAudit } from './audit.js';
import { placements } from './coverage.js';
import { checkPlan, courseCodesOf, placedIssueCounts, requirementsShort } from './plan-issues.js';
import { projectedTranscript } from './plan-projection.js';
import { type BoardTerm, type Placement, PLAN_ISSUE_CODES, PLAN_ISSUE_TABLE, type PlanIssue } from './types.js';
import { course as fixtureCourse, graded, group, term, ungraded, zzCurriculum, zzRegistrationRules } from './testing/fixtures.js';

vi.mock('./audit.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./audit.js')>();
  return { ...actual, degreeAudit: vi.fn(actual.degreeAudit) };
});

const PREREQUISITE_CITATION = 'QĐ 1175/QĐ-KHTN Điều 3.1.c';
const OFFERING_CITATION = 'QĐ 1175/QĐ-KHTN Điều 6.5, 7.1.a';
const CAP_CITATION = 'QĐ 1175/QĐ-KHTN Điều 7.2';
const IMPROVEMENT_CITATION = 'QĐ 1175/QĐ-KHTN Điều 14.2';
const CURRICULUM_CITATION = 'QĐ 1175/QĐ-KHTN Điều 15.1';
const GRADUATION_CITATION = 'QĐ 1175/QĐ-KHTN Điều 17.3.b';
const PASSING_GRADE_CITATION = 'QĐ 1175/QĐ-KHTN Điều 11.4';
const EARLIEST_FIXTURE_TERM = term(2024, 1);
const PLAN_MODEL_CITATION = 'Quy tắc lập kế hoạch của OmniCourse';
const PETITION_NOTE = 'Allowed by a petition that the faculty supports and the Rector approves (QĐ 1175/QĐ-KHTN Điều 7.2.b).';
const BELOW_MINIMUM_WARNING = 'Registering below the minimum needs written approval from the school, through a petition that the faculty supports and the Rector approves (QĐ 1175/QĐ-KHTN Điều 7.2.b).';

const course = (courseCode: string): Placement => ({ kind: 'course', courseCode, requirementGroupId: null, credits: null });
const slot = (requirementGroupId: string, credits: number): Placement => ({ kind: 'slot', courseCode: null, requirementGroupId, credits });
const at = (t: Term, ...placements: Placement[]): BoardTerm => ({ term: t, placements });

const ALL_CODES = zzCurriculum().groups.flatMap((g) => g.courses.map((c) => c.code));
const NONE: Record<string, string[]> = Object.fromEntries(ALL_CODES.map((c) => [c, []]));
const EVERY_TERM: Record<string, number[]> = Object.fromEntries(ALL_CODES.map((c) => [c, [1, 2, 3]]));
const PE_GROUP = group('pe', 'compulsory', 2, [fixtureCourse('ZZPE2', 2, { countsTowardTotal: false, countsTowardGpa: false })]);

interface Options {
  transcript?: TranscriptEntry[];
  rules?: CurriculumRules;
  prerequisites?: Record<string, string[]>;
  offering?: Record<string, number[]>;
  catalog?: Record<string, number>;
  currentTerm?: Term;
}

function check(terms: BoardTerm[], options: Options = {}) {
  const prerequisites = options.prerequisites ?? Object.fromEntries(ALL_CODES.map((c) => [c, []]));
  const offering = options.offering ?? Object.fromEntries(ALL_CODES.map((c) => [c, [1, 2, 3]]));
  return checkPlan({
    planId: 'plan-1',
    rules: { ...(options.rules ?? zzCurriculum()), prerequisites: new Map(Object.entries(prerequisites)), offeringTerms: new Map(Object.entries(offering)) as Map<string, Term['number'][]> },
    transcript: options.transcript ?? [],
    terms,
    catalogCredits: new Map(Object.entries(options.catalog ?? {})),
    currentTerm: options.currentTerm ?? EARLIEST_FIXTURE_TERM,
  });
}

const codes = (issues: PlanIssue[]) => issues.map((i) => i.code);
const termIssues = (issues: PlanIssue[]) => issues.filter((i) => i.code !== 'requirement_not_covered');

const COMPLETE_PLAN = [
  at(term(2024, 1), course('ZZA1'), course('ZZA2'), course('ZZN1')),
  at(term(2024, 2), course('ZZPE1'), course('ZZAT1'), course('ZZB1')),
  at(term(2024, 3), course('ZZC1'), course('ZZC2'), course('ZZT1')),
];

describe('checkPlan', () => {
  it('finds nothing in a complete plan within the caps whose rules are all recorded and met', () => {
    const report = check(COMPLETE_PLAN);
    expect(report.issues).toEqual([]);
    expect(report.planId).toBe('plan-1');
    expect(report.trainingType).toBe('advanced');
    expect(report.terms).toEqual([
      { term: term(2024, 1), kind: 'main', credits: 12, caps: { min: 10, max: 22 } },
      { term: term(2024, 2), kind: 'main', credits: 10, caps: { min: 10, max: 22 } },
      { term: term(2024, 3), kind: 'main', credits: 18, caps: { min: 10, max: 22 } },
    ]);
    expect(report.coverage).toMatchObject({ totalRequired: 38, totalCredits: 38, totalRemaining: 0, graduation: 'done' });
    expect(report.coverage.groups.every((g) => g.met)).toBe(true);
    expect(report.coverage.combinedMinimums).toEqual([{ id: 'bc', name: 'B + C', creditsMin: 12, credits: 12, remainingCredits: 0, met: true }]);
  });

  describe('prerequisites (Điều 3.1.c)', () => {
    const prerequisites = { ...Object.fromEntries(ALL_CODES.map((c) => [c, []])), ZZB1: ['ZZA2', 'ZZA1'] };

    it('reports a prerequisite neither passed nor placed in an earlier term; the same term is not before', () => {
      const report = check([at(term(2025, 1), course('ZZA1'), course('ZZB1'), course('ZZA2'))], { prerequisites });
      expect(termIssues(report.issues)).toEqual([
        {
          code: 'prerequisite_not_met',
          kind: 'violation',
          term: term(2025, 1),
          position: 1,
          courseCode: 'ZZB1',
          requirementGroupId: null,
          combinedMinimumId: null,
          missingCourseCodes: ['ZZA1', 'ZZA2'],
          offeredTermNumbers: [],
          credits: null,
          limit: null,
          requiredTerm: null,
          afterCourseCode: null,
          citation: PREREQUISITE_CITATION,
          message: 'ZZB1 needs ZZA1, ZZA2 passed before 2025–2026 term 1.',
        },
      ]);
    });

    it('counts a prerequisite placed in an earlier term, or passed in the transcript before the term', () => {
      const report = check([at(term(2025, 1), course('ZZA1'), course('ZZN1'), course('ZZC1')), at(term(2025, 2), course('ZZB1'), course('ZZC2'), course('ZZC3'))], {
        prerequisites,
        transcript: [graded('ZZA2', 4, 6, term(2024, 3))],
      });
      expect(codes(termIssues(report.issues))).toEqual([]);
    });

    it('counts a course in progress before the term, as the plan assumes it is passed', () => {
      const report = check([at(term(2025, 1), course('ZZB1'), course('ZZC1'), course('ZZC2'))], {
        prerequisites,
        transcript: [ungraded('ZZA1', 4, 'in_progress', term(2024, 3)), graded('ZZA2', 4, 7, term(2024, 1))],
      });
      expect(codes(termIssues(report.issues))).toEqual([]);
    });

    it('does not count a prerequisite whose last completed attempt failed (Điều 14.1.a)', () => {
      const report = check([at(term(2025, 1), course('ZZB1'), course('ZZC1'), course('ZZC2'))], {
        prerequisites,
        transcript: [graded('ZZA1', 4, 8, term(2024, 1)), graded('ZZA1', 4, 3, term(2024, 2)), graded('ZZA2', 4, 7, term(2024, 1))],
      });
      expect(termIssues(report.issues)).toMatchObject([{ code: 'prerequisite_not_met', courseCode: 'ZZB1', missingCourseCodes: ['ZZA1'] }]);
    });

    it('follows the transcript over a placement in a term it records a fail in, as coverage does', () => {
      const withA2 = { ...Object.fromEntries(ALL_CODES.map((c) => [c, []])), ZZA2: ['ZZA1'] };
      const report = check([at(term(2025, 1), course('ZZA1')), at(term(2025, 2), course('ZZA2'))], { prerequisites: withA2, transcript: [graded('ZZA1', 4, 3, term(2025, 1))] });
      expect(termIssues(report.issues)).toContainEqual(expect.objectContaining({ code: 'prerequisite_not_met', term: term(2025, 2), courseCode: 'ZZA2', missingCourseCodes: ['ZZA1'] }));
      expect(report.issues).toContainEqual(expect.objectContaining({ code: 'requirement_not_covered', requirementGroupId: 'a-bb', missingCourseCodes: ['ZZA1'] }));

      const later = check([at(term(2025, 1), course('ZZA1')), at(term(2025, 3), course('ZZA2'))], { prerequisites: withA2, transcript: [graded('ZZA1', 4, 3, term(2025, 2))] });
      expect(termIssues(later.issues)).toContainEqual(expect.objectContaining({ code: 'prerequisite_not_met', courseCode: 'ZZA2', missingCourseCodes: ['ZZA1'] }));

      for (const transcript of [[graded('ZZA1', 4, 6, term(2025, 1))], [ungraded('ZZA1', 4, 'in_progress', term(2025, 1))], [graded('ZZA1', 4, 3, term(2025, 1)), graded('ZZA1', 4, 7, term(2025, 2))]]) {
        const fine = check([at(term(2025, 1), course('ZZA1')), at(term(2025, 3), course('ZZA2'))], { prerequisites: withA2, transcript });
        expect(fine.issues.filter((i) => i.code === 'prerequisite_not_met')).toEqual([]);
      }
    });

    it('reports unrecorded prerequisites as unknown, never as met or not met', () => {
      const { ZZB1: _dropped, ...withoutB1 } = prerequisites;
      const report = check([at(term(2025, 1), course('ZZB1'), course('ZZC1'), course('ZZC2'))], { prerequisites: withoutB1 });
      expect(termIssues(report.issues)).toMatchObject([
        { code: 'prerequisites_not_recorded', kind: 'unknown', term: term(2025, 1), position: 0, courseCode: 'ZZB1', missingCourseCodes: [], citation: PREREQUISITE_CITATION },
      ]);
    });
  });

  describe('offering terms (Điều 6.5, 7.1.a)', () => {
    const offering = { ...Object.fromEntries(ALL_CODES.map((c) => [c, [1, 2, 3]])), ZZB1: [1, 3] };

    it('reports a course placed in a term number it is not taught in', () => {
      const report = check([at(term(2025, 2), course('ZZB1'), course('ZZC1'), course('ZZC2'))], { offering });
      expect(termIssues(report.issues)).toMatchObject([
        { code: 'not_offered', kind: 'violation', term: term(2025, 2), position: 0, courseCode: 'ZZB1', offeredTermNumbers: [1, 3], citation: OFFERING_CITATION },
      ]);
      expect(codes(termIssues(check([at(term(2025, 3), course('ZZB1'), course('ZZC1'), course('ZZC2'))], { offering }).issues))).toEqual([]);
    });

    it('reports unrecorded offering terms as unknown, never as offered or not', () => {
      const { ZZB1: _dropped, ...withoutB1 } = offering;
      const report = check([at(term(2025, 2), course('ZZB1'), course('ZZC1'), course('ZZC2'))], { offering: withoutB1 });
      expect(termIssues(report.issues)).toMatchObject([{ code: 'offering_terms_not_recorded', kind: 'unknown', courseCode: 'ZZB1', offeredTermNumbers: [], citation: OFFERING_CITATION }]);
    });
  });

  describe('credit caps (Điều 7.2, ADR 0012)', () => {
    it('flags a term below the minimum and one above the maximum, with the petition route, slots included', () => {
      const report = check([
        at(term(2025, 1), course('ZZA1'), slot('b', 3)),
        at(term(2025, 2), course('ZZA2'), course('ZZB1'), course('ZZB2'), course('ZZC1'), course('ZZC2'), course('ZZC3')),
      ]);
      expect(report.terms.map((t) => t.credits)).toEqual([7, 24]);
      expect(termIssues(report.issues)).toEqual([
        expect.objectContaining({ code: 'load_below_minimum', kind: 'flag', term: term(2025, 1), position: null, credits: 7, limit: 10, citation: CAP_CITATION }),
        expect.objectContaining({ code: 'load_above_maximum', kind: 'flag', term: term(2025, 2), position: null, credits: 24, limit: 22, citation: CAP_CITATION }),
      ]);
      expect(report.issues[0]!.message).toBe(`2025–2026 term 1 holds 7 credits, below the minimum of 10. ${BELOW_MINIMUM_WARNING}`);
      expect(report.issues[1]!.message).toBe(`2025–2026 term 2 holds 24 credits, above the maximum of 22. ${PETITION_NOTE}`);
    });

    it('applies the đại trà caps: term 3 is a summer term of at most 12, and GDTC is left out of the minimum', () => {
      const rules = zzCurriculum({ trainingType: 'standard' });
      const report = check(
        [
          at(term(2025, 1), course('ZZA1'), course('ZZA2'), course('ZZN1'), course('ZZPE1')),
          at(term(2025, 3), course('ZZB1'), course('ZZB2'), course('ZZC1'), course('ZZC2')),
        ],
        { rules },
      );
      expect(report.terms).toMatchObject([
        { kind: 'main', credits: 14, caps: { min: 14, max: 25 } },
        { kind: 'summer', credits: 16, caps: { min: null, max: 12 } },
      ]);
      expect(termIssues(report.issues)).toMatchObject([
        { code: 'load_below_minimum', term: term(2025, 1), credits: 12, limit: 14 },
        { code: 'load_above_maximum', term: term(2025, 3), credits: 16, limit: 12 },
      ]);
    });

    it('leaves a slot of a group outside the total out of the đại trà minimum, as its course would be', () => {
      const rules = zzCurriculum({ trainingType: 'standard', groups: [...zzCurriculum().groups, PE_GROUP] });
      const options = { rules, prerequisites: { ...NONE, ZZPE2: [] }, offering: { ...EVERY_TERM, ZZPE2: [1, 2, 3] } };
      const real = check([at(term(2025, 1), course('ZZA1'), course('ZZA2'), course('ZZB1'), course('ZZPE2'))], options);
      const held = check([at(term(2025, 1), course('ZZA1'), course('ZZA2'), course('ZZB1'), slot('pe', 2))], options);
      for (const report of [real, held]) {
        expect(report.terms[0]!.credits).toBe(14);
        expect(termIssues(report.issues)).toMatchObject([{ code: 'load_below_minimum', credits: 12, limit: 14 }]);
      }
      expect(termIssues(check([at(term(2025, 1), course('ZZA1'), course('ZZA2'), course('ZZB1'), slot('gone', 2))], options).issues)).toEqual([]);
    });

    describe('with a course whose credits are unknown', () => {
      const options = { prerequisites: { ...NONE, ZZGONE: [] }, offering: { ...EVERY_TERM, ZZGONE: [1, 2, 3] } };
      const loadIssues = (report: ReturnType<typeof check>) => report.issues.filter((i) => i.position === null && i.term !== null);

      it('reports the load as at least the known credits, never below the minimum', () => {
        const report = check([at(term(2025, 1), course('ZZA1'), course('ZZGONE'), course('ZZC1'))], options);
        expect(report.terms[0]).toMatchObject({ credits: 8, caps: { min: 10, max: 22 } });
        expect(loadIssues(report)).toEqual([
          expect.objectContaining({ code: 'load_not_checked', kind: 'unknown', term: term(2025, 1), position: null, credits: 8, limit: null, citation: CAP_CITATION }),
        ]);
        expect(loadIssues(report)[0]!.message).toBe('The credits of ZZGONE are unknown, so 2025–2026 term 1 holds at least 8 credits and is not checked against the caps of 10–22.');
      });

      it('cites letter 1856/KHTN-ĐT for the minimum and Điều 7.2 for the maximum when the letter lowers the minimum (#474)', () => {
        const report = check([at(term(2026, 1), course('ZZA1'), course('ZZGONE'), course('ZZC1'))], options);
        expect(report.terms[0]).toMatchObject({ credits: 8, caps: { min: 9, max: 22 } });
        expect(loadIssues(report)).toEqual([
          expect.objectContaining({ code: 'load_not_checked', credits: 8, citation: `CV 1856/KHTN-ĐT, QĐ 3087/QĐ-KHTN Điều 7.6.a; ${CAP_CITATION}` }),
        ]);
        expect(loadIssues(report)[0]!.message).toContain('not checked against the caps of 9–22.');
      });

      it('does not pass a known load under the maximum that the unknown credits may push over it', () => {
        const report = check([at(term(2025, 1), course('ZZT1'), course('ZZA1'), course('ZZA2'), course('ZZGONE'))], options);
        expect(loadIssues(report)).toMatchObject([{ code: 'load_not_checked', credits: 18 }]);
        expect(loadIssues(report)[0]!.message).toContain('not checked against the maximum of 22.');
      });

      it('cites only the cap it could not check: Điều 7.2 for the maximum, without the letter that lowers the minimum the load already reaches', () => {
        const report = check([at(term(2026, 1), course('ZZA1'), course('ZZA2'), course('ZZC1'), course('ZZGONE'))], options);
        expect(loadIssues(report)).toEqual([expect.objectContaining({ code: 'load_not_checked', credits: 12, citation: CAP_CITATION })]);
      });

      it('still flags a known load already above the maximum, and checks nothing else', () => {
        const report = check([at(term(2025, 1), course('ZZT1'), course('ZZA1'), course('ZZA2'), course('ZZC1'), course('ZZC2'), course('ZZGONE'))], options);
        expect(loadIssues(report)).toMatchObject([{ code: 'load_above_maximum', kind: 'flag', credits: 26, limit: 22 }]);
      });

      it('reports the đại trà minimum as not checked even above the maximum, and the summer term against its maximum only', () => {
        const rules = zzCurriculum({ trainingType: 'standard', groups: [...zzCurriculum().groups, PE_GROUP] });
        const report = check([at(term(2025, 1), slot('pe', 24), course('ZZA1'), course('ZZGONE')), at(term(2025, 3), course('ZZA2'), course('ZZGONE2'))], {
          rules,
          prerequisites: { ...options.prerequisites, ZZGONE2: [] },
          offering: { ...options.offering, ZZGONE2: [1, 2, 3] },
        });
        expect(loadIssues(report)).toMatchObject([
          { code: 'load_not_checked', term: term(2025, 1), credits: 28 },
          { code: 'load_above_maximum', term: term(2025, 1), credits: 28, limit: 25 },
          { code: 'load_not_checked', term: term(2025, 3), credits: 4 },
        ]);
        expect(loadIssues(report)[0]!.message).toContain('not checked against the minimum of 14.');
        expect(loadIssues(report)[0]!.citation).toBe(CAP_CITATION);
        expect(loadIssues(report)[2]!.message).toContain('not checked against the maximum of 12.');
      });

      it('reports only that the caps are not checked when the training type is not recorded either', () => {
        const report = check([at(term(2025, 1), course('ZZA1'), course('ZZGONE'))], { ...options, rules: zzCurriculum({ trainingType: null }) });
        expect(loadIssues(report)).toMatchObject([{ code: 'caps_not_checked', credits: 4 }]);
      });
    });

    it('reports the caps as not checked when the training type is not recorded', () => {
      const report = check([at(term(2025, 1), course('ZZA1'))], { rules: zzCurriculum({ trainingType: null }) });
      expect(report.trainingType).toBeNull();
      expect(report.terms).toEqual([{ term: term(2025, 1), kind: null, credits: 4, caps: null }]);
      expect(termIssues(report.issues)).toMatchObject([{ code: 'caps_not_checked', kind: 'unknown', term: term(2025, 1), credits: 4, citation: CAP_CITATION }]);
    });
    describe('with a course the transcript records as exempt (Điều 7.1.b; decision R2, #240 and #309)', () => {
      const PLAN = [at(term(2025, 1), course('ZZA1'), course('ZZA2'), course('ZZC1'))];

      it('leaves it out of the load of the term the transcript records it exempt in, for both caps', () => {
        expect(check(PLAN).terms[0]!.credits).toBe(12);
        const report = check(PLAN, { transcript: [ungraded('ZZC1', 4, 'exempt', term(2025, 1))] });
        expect(report.terms[0]).toMatchObject({ credits: 8, caps: { min: 10, max: 22 } });
        expect(termIssues(report.issues)).toMatchObject([{ code: 'load_below_minimum', term: term(2025, 1), credits: 8, limit: 10 }]);
      });

      it('leaves it out of the load even when its credits are unknown, and still reports the unknown credits', () => {
        const options = { prerequisites: { ...NONE, ZZGONE: [] }, offering: { ...EVERY_TERM, ZZGONE: [1, 2, 3] } };
        const report = check([at(term(2025, 1), course('ZZA1'), course('ZZGONE'), course('ZZC1'))], { ...options, transcript: [ungraded('ZZGONE', 3, 'exempt', term(2025, 1))] });
        expect(report.terms[0]!.credits).toBe(8);
        expect(codes(termIssues(report.issues))).toEqual(['load_below_minimum', 'credits_not_recorded', 'not_in_curriculum']);
      });

      it('counts it when the term holds another row of it beside the exempt one, in either order', () => {
        const exempt = ungraded('ZZC1', 4, 'exempt', term(2025, 1));
        const others = [graded('ZZC1', 4, 8, term(2025, 1)), ungraded('ZZC1', 4, 'in_progress', term(2025, 1)), ungraded('ZZC1', 4, 'pass', term(2025, 1))];
        for (const other of others) {
          expect(check(PLAN, { transcript: [other, exempt] }).terms[0]!.credits).toBe(12);
          expect(check(PLAN, { transcript: [exempt, other] }).terms[0]!.credits).toBe(12);
        }
      });

      it('counts it in a term other than the one the transcript records it exempt in', () => {
        const report = check(PLAN, { transcript: [ungraded('ZZC1', 4, 'exempt', term(2024, 3))] });
        expect(report.terms[0]!.credits).toBe(12);
        expect(codes(termIssues(report.issues))).not.toContain('load_below_minimum');
      });

      it('gives the course the same load as the audit for the same term, whatever its rows (answer R2.4)', () => {
        const sat = term(2025, 1);
        const exempt = ungraded('ZZC1', 4, 'exempt', sat);
        const pass = ungraded('ZZC1', 4, 'pass', sat);
        const cases: [TranscriptEntry[], number][] = [
          [[graded('ZZC1', 4, 8, sat), exempt], 4],
          [[ungraded('ZZC1', 4, 'in_progress', sat), exempt], 4],
          [[pass, exempt], 4],
          [[exempt, pass], 4],
          [[exempt, ungraded('ZZC1', 4, 'exempt', sat)], 0],
        ];
        for (const [transcript, load] of cases) {
          expect(degreeAudit(zzCurriculum(), transcript).terms[0]!.loadCredits).toBe(load);
          expect(check([at(sat, course('ZZC1'))], { transcript }).terms[0]!.credits).toBe(load);
        }
      });
    });
    describe('with courses in progress in the current term (Thắng, 10 Dec 2026, #509)', () => {
      const NOW = term(2025, 1);
      const IN_PROGRESS = [ungraded('ZZA1', 4, 'in_progress', NOW), ungraded('ZZA2', 3, 'in_progress', NOW)];
      const checkNow = (...terms: BoardTerm[]) => check(terms, { transcript: IN_PROGRESS, currentTerm: NOW });

      it('counts the fewer credits of two rows of one course, in either row order (#585)', () => {
        const twice = [ungraded('ZZA1', 2, 'in_progress', NOW), ungraded('ZZA1', 4, 'in_progress', NOW)];
        for (const transcript of [twice, [...twice].reverse()]) expect(check([at(NOW)], { transcript, currentTerm: NOW }).terms[0]!.credits).toBe(2);
      });

      it('counts them in the load of the current term beside the planned courses', () => {
        const report = checkNow(at(NOW, course('ZZC1')));
        expect(report.terms[0]).toMatchObject({ term: NOW, credits: 11, caps: { min: 10, max: 22 } });
        expect(codes(termIssues(report.issues))).not.toContain('load_below_minimum');
      });

      it('gives an empty current term the load the audit gives that term', () => {
        const report = checkNow(at(NOW));
        const audited = degreeAudit(zzCurriculum(), IN_PROGRESS).terms.find((t) => t.term.year === NOW.year && t.term.number === NOW.number);
        expect(audited?.loadCredits).toBe(7);
        expect(report.terms[0]!.credits).toBe(audited?.loadCredits);
        expect(termIssues(report.issues)).toMatchObject([{ code: 'load_below_minimum', term: NOW, credits: 7, limit: 10 }]);
      });

      it('counts a course in progress once when the plan also places it in the current term', () => {
        expect(checkNow(at(NOW, course('ZZA1'), course('ZZC1'))).terms[0]!.credits).toBe(11);
      });

      it('leaves them out of every other term', () => {
        const report = checkNow(at(NOW), at(term(2025, 2), course('ZZC1')));
        expect(report.terms.map((t) => t.credits)).toEqual([7, 4]);
      });

      it('leaves out a course the transcript has already graded in the current term', () => {
        expect(check([at(NOW, course('ZZA2'))], { transcript: [graded('ZZA1', 4, 8, NOW)], currentTerm: NOW }).terms[0]!.credits).toBe(4);
      });

      it('leaves a course in progress outside the cohort total out of the đại trà minimum, as a planned one would be', () => {
        const inProgress = [ungraded('ZZPE1', 2, 'in_progress', NOW), ungraded('ZZA1', 4, 'in_progress', NOW), ungraded('ZZA2', 4, 'in_progress', NOW), ungraded('ZZN1', 4, 'in_progress', NOW)];
        const report = check([at(NOW)], { rules: zzCurriculum({ trainingType: 'standard' }), transcript: inProgress, currentTerm: NOW });
        expect(report.terms[0]!.credits).toBe(14);
        expect(termIssues(report.issues)).toMatchObject([{ code: 'load_below_minimum', credits: 12, limit: 14 }]);
      });

      it('counts a course in progress that the curriculum does not list, at its transcript credits', () => {
        const report = check([at(NOW, course('ZZC1'))], { transcript: [...IN_PROGRESS, ungraded('ZZX9', 3, 'in_progress', NOW)], currentTerm: NOW });
        expect(report.terms[0]!.credits).toBe(14);
      });

      it('leaves out a course the transcript still shows in progress in an earlier term', () => {
        const stale = [ungraded('ZZA1', 4, 'in_progress', term(2024, 3))];
        expect(check([at(NOW, course('ZZC1'))], { transcript: stale, currentTerm: NOW }).terms[0]!.credits).toBe(4);
      });
    });
  });

  describe('repeats', () => {
    it('reports a course placed twice, at its second placement (an unsaved draft: the database refuses it)', () => {
      const report = check([at(term(2025, 1), course('ZZA1'), course('ZZB1'), course('ZZC1')), at(term(2025, 2), course('ZZC2'), course('ZZB1'), course('ZZC3'))]);
      expect(termIssues(report.issues)).toEqual([
        expect.objectContaining({ code: 'placed_twice', kind: 'violation', term: term(2025, 2), position: 1, courseCode: 'ZZB1', citation: PLAN_MODEL_CITATION }),
      ]);
    });

    it('flags a course the transcript has passed before the term, as a grade improvement (Điều 14.2)', () => {
      const transcript = [graded('ZZA1', 4, 6, term(2024, 1)), graded('ZZA2', 4, 4, term(2024, 1)), graded('ZZN1', 4, 7, term(2025, 1))];
      const report = check([at(term(2025, 1), course('ZZA1'), course('ZZA2'), course('ZZN1'))], { transcript });
      expect(termIssues(report.issues)).toEqual([
        expect.objectContaining({ code: 'already_passed', kind: 'flag', term: term(2025, 1), position: 0, courseCode: 'ZZA1', citation: IMPROVEMENT_CITATION }),
      ]);
    });

    it('flags a course in progress before the term, which the plan assumes passes, and not one passed too', () => {
      const report = check([at(term(2025, 2), course('ZZA1'), course('ZZC1'), course('ZZC2'))], { transcript: [ungraded('ZZA1', 4, 'in_progress', term(2025, 1))] });
      expect(termIssues(report.issues)).toEqual([
        expect.objectContaining({ code: 'already_in_progress', kind: 'flag', term: term(2025, 2), position: 0, courseCode: 'ZZA1', citation: IMPROVEMENT_CITATION }),
      ]);
      expect(report.issues[0]!.message).toBe('ZZA1 is in progress before 2025–2026 term 2, and the plan assumes it passes. Taking it again is a grade improvement, or a retake if it fails.');

      const improving = check([at(term(2025, 2), course('ZZA1'), course('ZZC1'), course('ZZC2'))], {
        transcript: [graded('ZZA1', 4, 6, term(2024, 1)), ungraded('ZZA1', 4, 'in_progress', term(2025, 1))],
      });
      expect(codes(termIssues(improving.issues))).toEqual(['already_passed']);
    });
  });

  describe('courses outside the curriculum', () => {
    it('flags a catalog course no group lists, counts its credits in the load, and finds no recorded rules for it', () => {
      const report = check([at(term(2025, 1), course('ZZA1'), course('ZZX9'), course('ZZC1'))], { catalog: { ZZX9: 3 } });
      expect(report.terms[0]!.credits).toBe(11);
      expect(codes(termIssues(report.issues))).toEqual(['not_in_curriculum', 'prerequisites_not_recorded', 'offering_terms_not_recorded']);
      expect(report.issues[0]).toMatchObject({ courseCode: 'ZZX9', position: 1, kind: 'flag', citation: CURRICULUM_CITATION });
    });

    it('reports a course missing from the catalog as unknown credits, left out of the load', () => {
      const report = check([at(term(2025, 1), course('ZZA1'), course('ZZGONE'), course('ZZC1'), course('ZZC2'))], {
        prerequisites: { ZZGONE: [], ZZA1: [], ZZC1: [], ZZC2: [] },
        offering: { ZZGONE: [1], ZZA1: [1], ZZC1: [1], ZZC2: [1] },
      });
      expect(report.terms[0]!.credits).toBe(12);
      expect(termIssues(report.issues)).toMatchObject([
        { code: 'load_not_checked', kind: 'unknown', credits: 12, position: null },
        { code: 'credits_not_recorded', kind: 'unknown', courseCode: 'ZZGONE', position: 1 },
        { code: 'not_in_curriculum', courseCode: 'ZZGONE' },
      ]);
    });
  });

  describe('coverage with the plan completed (Điều 17.3.b)', () => {
    it('projects one sitting for a course the plan places in a term the transcript already has it in', () => {
      const terms = [at(term(2025, 1), course('ZZA1'), course('ZZA2')), at(term(2025, 2), course('ZZB1'))];
      const transcript = [ungraded('ZZA1', 3, 'in_progress', term(2025, 1)), graded('ZZB1', 4, 3, term(2024, 3))];
      const { entries } = projectedTranscript({ planId: 'plan-1', rules: zzCurriculum(), transcript, terms, catalogCredits: new Map(), currentTerm: EARLIEST_FIXTURE_TERM }, placements(zzCurriculum()), terms);
      expect(entries).toEqual([
        { ...transcript[0], result: 'pass' },
        transcript[1],
        { courseCode: 'ZZA2', courseName: 'ZZA2', credits: 4, result: 'pass', grade: null, term: term(2025, 1) },
        { courseCode: 'ZZB1', courseName: 'ZZB1', credits: 4, result: 'pass', grade: null, term: term(2025, 2) },
      ]);
    });

    it('counts a course the plan places in a term the transcript already has it in once, as the transcript says', () => {
      const cases: [TranscriptEntry, number][] = [
        [ungraded('ZZA1', 3, 'in_progress', term(2025, 1)), 3 + 4],
        [ungraded('ZZA1', 5, 'in_progress', term(2025, 1)), 4 + 4],
        [ungraded('ZZA1', 3, 'exempt', term(2025, 1)), 3 + 4],
        [graded('ZZA1', 3, 8, term(2025, 1)), 3 + 4],
        [ungraded('ZZA1', 4, 'fail', term(2025, 1)), 4],
        [graded('ZZA1', 4, 3, term(2025, 1)), 4],
      ];
      for (const courseName of ['đại số', 'Algebra']) {
        for (const [row, counted] of cases) {
          const report = check([at(term(2025, 1), course('ZZA1'), course('ZZA2'), course('ZZC1'))], { transcript: [{ ...row, courseName }] });
          const group = report.coverage.groups.find((g) => g.id === 'a-bb');
          expect(group?.credits).toBe(counted);
          expect(group?.met).toBe(counted > 4);
        }
      }
    });

    it('names a failed course in every compulsory group that lists it, not only the one it counts in', () => {
      const rules = zzCurriculum({
        groups: [group('p', 'compulsory', 8, [fixtureCourse('ZZP1', 4), fixtureCourse('ZZF1', 4)]), group('q', 'compulsory', 8, [fixtureCourse('ZZQ1', 4), fixtureCourse('ZZF1', 4)])],
        combinedMinimums: [],
        totalCreditsMin: 12,
      });
      const report = check([at(term(2025, 1), course('ZZP1'), course('ZZQ1'))], {
        rules,
        transcript: [graded('ZZF1', 4, 3)],
        prerequisites: { ZZP1: [], ZZQ1: [] },
        offering: { ZZP1: [1], ZZQ1: [1] },
      });
      const groups = report.issues.filter((i) => i.code === 'requirement_not_covered' && i.requirementGroupId !== null);
      expect(groups.map((i) => [i.requirementGroupId, i.missingCourseCodes])).toEqual([
        ['p', ['ZZF1']],
        ['q', ['ZZF1']],
      ]);
    });

    it('does not name a passed course counted in another compulsory group as missing', () => {
      const rules = zzCurriculum({
        groups: [group('p', 'compulsory', 8, [fixtureCourse('ZZP1', 4), fixtureCourse('ZZS1', 4)]), group('q', 'compulsory', 8, [fixtureCourse('ZZQ1', 4), fixtureCourse('ZZS1', 4)])],
        combinedMinimums: [],
        totalCreditsMin: 12,
      });
      const report = check([at(term(2025, 1), course('ZZP1'))], { rules, transcript: [graded('ZZS1', 4, 8)], prerequisites: { ZZP1: [] }, offering: { ZZP1: [1] } });
      const groups = report.issues.filter((i) => i.code === 'requirement_not_covered' && i.requirementGroupId !== null);
      expect(groups.map((i) => [i.requirementGroupId, i.missingCourseCodes])).toEqual([['q', ['ZZQ1']]]);
    });

    it('reports each group, combined minimum and the total still short, after the term issues', () => {
      const report = check([at(term(2025, 1), course('ZZA1'), course('ZZB1'), course('ZZT2'))]);
      const coverage = report.issues.filter((i) => i.code === 'requirement_not_covered');
      expect(report.issues.slice(-coverage.length)).toEqual(coverage);
      expect(coverage).toEqual([
        expect.objectContaining({ kind: 'violation', term: null, requirementGroupId: 'a-bb', missingCourseCodes: ['ZZA2'], credits: 4, limit: 8, citation: GRADUATION_CITATION }),
        expect.objectContaining({ requirementGroupId: 'a-tc', missingCourseCodes: [], credits: 0, limit: 4 }),
        expect.objectContaining({ requirementGroupId: 'non', missingCourseCodes: ['ZZN1', 'ZZPE1'], credits: 0, limit: 4 }),
        expect.objectContaining({ requirementGroupId: 'tn', credits: 5, limit: 10 }),
        expect.objectContaining({ requirementGroupId: null, combinedMinimumId: 'bc', credits: 4, limit: 12 }),
        expect.objectContaining({ requirementGroupId: null, combinedMinimumId: null, credits: 13, limit: 38 }),
      ]);
      expect(coverage[0]!.message).toBe('With the plan completed, "Group a-bb" still needs ZZA2.');
      expect(coverage[1]!.message).toBe('With the plan completed, "Group a-tc" has 0 of 4 credits.');
      expect(report.coverage).toMatchObject({ totalCredits: 13, totalRemaining: 25, graduation: 'not_yet' });
      expect(report.coverage.groups.find((g) => g.id === 'b')).toEqual({ id: 'b', name: 'Group b', nameEn: null, kind: 'elective', requiredCredits: 4, credits: 4, remainingCredits: 0, met: true });
    });

    it('words a group short of its requirement by its English name, and carries that name in the coverage (#747)', () => {
      const zz = zzCurriculum();
      const rules = { ...zz, groups: zz.groups.map((g) => (g.id === 'a-bb' ? { ...g, nameEn: 'Core in English' } : g)) };
      const report = check([at(term(2025, 1), course('ZZA1'))], { rules });
      const short = report.issues.find((i) => i.code === 'requirement_not_covered' && i.requirementGroupId === 'a-bb');
      expect(short?.message).toBe('With the plan completed, "Core in English" still needs ZZA2.');
      expect(report.coverage.groups.find((g) => g.id === 'a-bb')).toMatchObject({ name: 'Group a-bb', nameEn: 'Core in English' });
    });

    it('counts the transcript, courses in progress and slots as the course chosen for them would count', () => {
      const transcript = [graded('ZZA1', 4, 8, term(2024, 1)), graded('ZZA2', 4, 7, term(2024, 1)), ungraded('ZZN1', 4, 'in_progress', term(2024, 2))];
      const report = check(
        [
          at(term(2024, 3), course('ZZPE1'), slot('a-tc', 8), course('ZZB1')),
          at(term(2025, 1), course('ZZC1'), course('ZZT1')),
        ],
        { transcript },
      );
      expect(report.issues).toEqual([]);
      expect(report.coverage.groups.find((g) => g.id === 'a-tc')).toMatchObject({ credits: 8, met: true });
      expect(report.coverage.groups.find((g) => g.id === 'c')).toMatchObject({ credits: 8, met: true });
      expect(report.coverage).toMatchObject({ totalCredits: 38, graduation: 'done' });
    });

    it.each([
      { scheduled: [], missingOptions: [['ZZT1'], ['ZZT2', 'ZZT3']], remainingCredits: 10, met: false, choices: 'ZZT1 or ZZT2 + ZZT3' },
      { scheduled: ['ZZT2'], missingOptions: [['ZZT1'], ['ZZT3']], remainingCredits: 5, met: false, choices: 'ZZT1 or ZZT3' },
      { scheduled: ['ZZT2', 'ZZT3'], remainingCredits: 0, met: true },
    ])('explains graduation options with a saved slot and courses $scheduled', ({ scheduled, missingOptions, remainingCredits, met, choices }) => {
      const rules = zzCurriculum();
      rules.groups = rules.groups.map((g) => (g.id === 'tn' ? { ...g, options: [['ZZT1'], ['ZZT2', 'ZZT3']] } : g));
      const report = check([at(term(2025, 1), slot('tn', 10), ...scheduled.map(course))], { rules });
      const coverage = report.coverage.groups.find((g) => g.id === 'tn');
      const issue = report.issues.find((i) => i.requirementGroupId === 'tn');
      expect(coverage).toMatchObject({ met, remainingCredits });
      if (!choices) {
        expect(issue).toBeUndefined();
        expect(coverage?.missingOptions).toBeUndefined();
        return;
      }
      expect(coverage).toMatchObject({ credits: 10, missingOptions });
      expect(issue).toMatchObject({ code: 'requirement_not_covered', missingOptions, message: `With the plan completed, "Group tn" still needs one option: ${choices}.` });
    });

    it('counts slots of two groups each in its own group', () => {
      const report = check([at(term(2027, 1), slot('b', 4)), at(term(2027, 2), slot('a-tc', 4))]);
      expect(report.coverage.groups.filter((g) => g.id === 'b' || g.id === 'a-tc')).toMatchObject([
        { id: 'a-tc', credits: 4, met: true },
        { id: 'b', credits: 4, met: true },
      ]);
    });

    it('counts a slot toward the total only when every course of its group counts toward it', () => {
      const rules = zzCurriculum({ groups: [...zzCurriculum().groups, PE_GROUP] });
      const options = { rules, prerequisites: { ...NONE, ZZPE2: [] }, offering: { ...EVERY_TERM, ZZPE2: [1, 2, 3] } };
      const total = (...placements: Placement[]) => check([at(term(2025, 1), ...placements)], options).coverage.totalCredits;
      expect(total(course('ZZA1'))).toBe(4);
      expect(total(course('ZZA1'), course('ZZPE2'))).toBe(4);
      expect(total(course('ZZA1'), slot('pe', 2))).toBe(4);
      expect(total(course('ZZA1'), slot('non', 2))).toBe(4);
      expect(total(course('ZZA1'), slot('b', 4))).toBe(8);
    });

    it('says nothing about the total when the cohort total is not recorded', () => {
      const report = check(COMPLETE_PLAN.slice(0, 1), { rules: zzCurriculum({ totalCreditsMin: null }) });
      expect(report.coverage).toMatchObject({ totalRequired: null, totalRemaining: null });
      expect(report.issues.some((i) => i.code === 'requirement_not_covered' && i.requirementGroupId === null && i.combinedMinimumId === null)).toBe(false);
    });
  });

  describe('a course placed in a term that is over (Điều 11.4; decision R1, #240 and #308)', () => {
    const NOW = term(2026, 1);
    const prerequisites = { ...NONE, ZZB1: ['ZZA1'], ZZC1: ['ZZB1'] };
    const past = (terms: BoardTerm[], transcript: TranscriptEntry[] = []) => check(terms, { prerequisites, transcript, currentTerm: NOW });
    const pastFlags = (issues: PlanIssue[]) => issues.filter((i) => i.code === 'past_term_no_attempt').map((i) => i.courseCode);
    const missing = (issues: PlanIssue[], courseCode: string) => issues.find((i) => i.code === 'prerequisite_not_met' && i.courseCode === courseCode)?.missingCourseCodes ?? [];

    it('flags a course placed before the current term with no attempt, drops it from prerequisites and coverage, and keeps it in the load', () => {
      const report = past([at(term(2025, 2), course('ZZA1')), at(term(2026, 2), course('ZZB1'))]);
      expect(termIssues(report.issues).filter((i) => !i.code.startsWith('load_'))).toEqual([
        {
          code: 'past_term_no_attempt',
          kind: 'flag',
          term: term(2025, 2),
          position: 0,
          courseCode: 'ZZA1',
          requirementGroupId: null,
          combinedMinimumId: null,
          missingCourseCodes: [],
          offeredTermNumbers: [],
          credits: null,
          limit: null,
          requiredTerm: null,
          afterCourseCode: null,
          citation: PASSING_GRADE_CITATION,
          message: 'ZZA1 is placed in 2025–2026 term 2, which is over, but the transcript has no attempt of it in that term or later, so this placement does not count as passed.',
        },
        expect.objectContaining({ code: 'prerequisite_not_met', courseCode: 'ZZB1', missingCourseCodes: ['ZZA1'] }),
      ]);
      expect(report.coverage.totalCredits).toBe(4);
      expect(report.terms.map((t) => t.credits)).toEqual([4, 4]);
    });

    it('assumes a course placed in the current term or a later one passes', () => {
      const cases: [Term, string[], number][] = [
        [term(2025, 3), ['ZZA1'], 4],
        [NOW, [], 8],
        [term(2026, 2), [], 8],
      ];
      for (const [placedIn, flagged, credits] of cases) {
        const report = past([at(placedIn, course('ZZA1')), at(term(2027, 1), course('ZZB1'))]);
        expect(pastFlags(report.issues)).toEqual(flagged);
        expect(missing(report.issues, 'ZZB1')).toEqual(flagged);
        expect(report.coverage.totalCredits).toBe(credits);
      }
    });

    it('follows any attempt in the placement term or later, in progress included, as it does today', () => {
      const attempts: [TranscriptEntry, string[], number][] = [
        [graded('ZZA1', 4, 7, term(2025, 2)), [], 8],
        [ungraded('ZZA1', 4, 'exempt', term(2025, 2)), [], 8],
        [graded('ZZA1', 4, 3, term(2025, 2)), ['ZZA1'], 4],
        [ungraded('ZZA1', 4, 'in_progress', term(2025, 2)), [], 8],
        [graded('ZZA1', 4, 8, term(2025, 3)), [], 8],
        [graded('ZZA1', 4, 3, term(2025, 3)), ['ZZA1'], 4],
        [ungraded('ZZA1', 4, 'in_progress', NOW), [], 8],
      ];
      for (const [row, notMet, credits] of attempts) {
        const report = past([at(term(2025, 2), course('ZZA1')), at(term(2026, 2), course('ZZB1'))], [row]);
        expect(pastFlags(report.issues)).toEqual([]);
        expect(missing(report.issues, 'ZZB1')).toEqual(notMet);
        expect(report.coverage.totalCredits).toBe(credits);
      }
    });

    it('flags a course that failed before the placement term and has no attempt in or after it', () => {
      const report = past([at(term(2025, 2), course('ZZA1')), at(term(2026, 2), course('ZZB1'))], [graded('ZZA1', 4, 3, term(2024, 3))]);
      expect(pastFlags(report.issues)).toEqual(['ZZA1']);
      expect(missing(report.issues, 'ZZB1')).toEqual(['ZZA1']);
      expect(report.coverage.totalCredits).toBe(4);
    });

    it('still counts what the transcript records before the placement term: a pass, or a course in progress', () => {
      const records: TranscriptEntry[] = [graded('ZZA1', 4, 7, term(2024, 3)), ungraded('ZZA1', 4, 'in_progress', term(2025, 1))];
      for (const row of records) {
        const report = past([at(term(2025, 2), course('ZZA1')), at(term(2026, 2), course('ZZB1'))], [row]);
        expect(pastFlags(report.issues)).toEqual(['ZZA1']);
        expect(missing(report.issues, 'ZZB1')).toEqual([]);
        expect(report.coverage.totalCredits).toBe(8);
      }
    });

    it('carries the missing prerequisite down a chain through the course it drops', () => {
      const terms = [at(term(2025, 1), course('ZZA1')), at(term(2025, 2), course('ZZB1')), at(term(2026, 2), course('ZZC1'))];
      const report = past(terms, [graded('ZZA1', 4, 7, term(2025, 1))]);
      expect(pastFlags(report.issues)).toEqual(['ZZB1']);
      expect(missing(report.issues, 'ZZB1')).toEqual([]);
      expect(missing(report.issues, 'ZZC1')).toEqual(['ZZB1']);
      const unrecorded = past(terms);
      expect(pastFlags(unrecorded.issues)).toEqual(['ZZA1', 'ZZB1']);
      expect(missing(unrecorded.issues, 'ZZB1')).toEqual(['ZZA1']);
      expect(missing(unrecorded.issues, 'ZZC1')).toEqual(['ZZB1']);
    });

    it('still counts a slot placed in a term that is over', () => {
      const report = past([at(term(2025, 1), slot('b', 4))]);
      expect(pastFlags(report.issues)).toEqual([]);
      expect(report.coverage.groups.find((g) => g.id === 'b')).toMatchObject({ credits: 4, met: true });
      expect(report.terms[0]!.credits).toBe(4);
    });

    it('adds no projected pass for the course it drops', () => {
      const terms = [at(term(2025, 2), course('ZZA1'), course('ZZA2'))];
      const transcript = [graded('ZZA2', 4, 7, term(2025, 2))];
      const { entries } = projectedTranscript({ planId: 'plan-1', rules: zzCurriculum(), transcript, terms, catalogCredits: new Map(), currentTerm: NOW }, placements(zzCurriculum()), terms);
      expect(entries).toEqual(transcript);
    });
  });

  it('orders issues by term even when the board is not, and an empty plan has only coverage issues', () => {
    const report = check([at(term(2025, 2), course('ZZC1')), at(term(2025, 1), course('ZZA1'))]);
    expect(report.terms.map((t) => t.term)).toEqual([term(2025, 1), term(2025, 2)]);
    expect(termIssues(report.issues).map((i) => i.term)).toEqual([term(2025, 1), term(2025, 2)]);
    const empty = check([]);
    expect(empty.terms).toEqual([]);
    expect(new Set(codes(empty.issues))).toEqual(new Set(['requirement_not_covered']));
  });
});

describe('checkPlan: registration rules (#449, ADR 0022)', () => {
  const rules = zzCurriculum({ registrationRules: zzRegistrationRules() });
  const registrationIssues = (terms: BoardTerm[], transcript: TranscriptEntry[] = []) =>
    check(terms, { rules, transcript }).issues.filter((i) => i.code === 'before_earliest_term' || i.code === 'not_directly_after');

  it('reports a course placed before its earliest term for the cohort, as a violation naming that term', () => {
    expect(registrationIssues([at(term(2025, 1), course('ZZA1'), course('ZZT1'))])).toEqual([
      {
        code: 'before_earliest_term',
        kind: 'violation',
        term: term(2025, 1),
        position: 1,
        courseCode: 'ZZT1',
        requirementGroupId: null,
        combinedMinimumId: null,
        missingCourseCodes: [],
        offeredTermNumbers: [],
        credits: null,
        limit: null,
        requiredTerm: term(2025, 2),
        afterCourseCode: null,
        citation: 'Chương trình đào tạo: Kế hoạch giảng dạy',
        message: 'ZZT1 is taken no earlier than 2025–2026 term 2 for the 2024 cohort, not in 2025–2026 term 1.',
      },
    ]);
  });

  it('accepts the earliest term and later ones, and checks no course without a rule', () => {
    expect(registrationIssues([at(term(2024, 1), course('ZZA1')), at(term(2024, 3), course('ZZB2')), at(term(2025, 2), course('ZZT1')), at(term(2026, 1), course('ZZC1'))])).toEqual([]);
    expect(registrationIssues([at(term(2024, 2), course('ZZB2'))]).map((i) => [i.courseCode, i.requiredTerm])).toEqual([['ZZB2', term(2024, 3)]]);
  });

  it('accepts capstone 2 in the term right after capstone 1, and reports it anywhere else with the term it belongs in', () => {
    expect(registrationIssues([at(term(2025, 2), course('ZZT2')), at(term(2025, 3), course('ZZT3'))])).toEqual([]);
    const later = registrationIssues([at(term(2025, 2), course('ZZT2')), at(term(2026, 1), course('ZZT3'))]);
    expect(later).toMatchObject([
      {
        code: 'not_directly_after',
        kind: 'violation',
        courseCode: 'ZZT3',
        term: term(2026, 1),
        requiredTerm: term(2025, 3),
        afterCourseCode: 'ZZT2',
        citation: 'Chương trình đào tạo: Kiến thức tốt nghiệp; thông báo của Bộ phận Giáo vụ',
        message: 'ZZT3 is registered in the term right after ZZT2, 2025–2026 term 3, not in 2026–2027 term 1.',
      },
    ]);
    expect(registrationIssues([at(term(2025, 2), course('ZZT2'), course('ZZT3'))]).map((i) => i.code)).toEqual(['not_directly_after']);
  });

  it('reads capstone 1 from the transcript when the plan does not place it, and says nothing while it is neither placed nor taken', () => {
    const passed = [graded('ZZT2', 5, 8, term(2025, 2))];
    expect(registrationIssues([at(term(2025, 3), course('ZZT3'))], passed)).toEqual([]);
    expect(registrationIssues([at(term(2026, 2), course('ZZT3'))], passed).map((i) => i.requiredTerm)).toEqual([term(2025, 3)]);
    expect(registrationIssues([at(term(2026, 2), course('ZZT3'))])).toEqual([]);
  });

  describe('a retake of both capstone courses after a failed capstone 2 (Thắng, 9 Dec 2026, #449 answer 1)', () => {
    const NOW = term(2026, 1);
    const firstTry = [graded('ZZT2', 5, 8, term(2025, 2)), graded('ZZT3', 5, 3, term(2025, 3))];
    const retakeIssues = (terms: BoardTerm[], transcript: TranscriptEntry[]) =>
      check(terms, { rules, transcript, currentTerm: NOW }).issues.filter((i) => i.code === 'not_directly_after');
    const history = [at(term(2025, 2), course('ZZT2')), at(term(2025, 3), course('ZZT3'))];

    it('accepts both retaken in consecutive terms, each capstone 2 after the latest capstone 1 before it', () => {
      expect(retakeIssues([...history, at(term(2026, 2), course('ZZT2')), at(term(2026, 3), course('ZZT3'))], firstTry)).toEqual([]);
    });

    it('reports capstone 2 retaken alone, after the capstone 1 of the first try', () => {
      expect(retakeIssues([...history, at(term(2026, 3), course('ZZT3'))], firstTry).map((i) => [i.term, i.requiredTerm])).toEqual([[term(2026, 3), term(2025, 3)]]);
    });

    it('reads the retaken capstone 1 from the transcript too, when the plan does not place it', () => {
      const retaken = [...firstTry, ungraded('ZZT2', 5, 'in_progress', term(2026, 1))];
      expect(retakeIssues([at(term(2026, 2), course('ZZT3'))], retaken)).toEqual([]);
      expect(retakeIssues([at(term(2026, 3), course('ZZT3'))], firstTry).map((i) => i.requiredTerm)).toEqual([term(2025, 3)]);
    });
  });
});

describe('checkPlan: accumulated credits at registration (#449, ADR 0022)', () => {
  const MINIMUM = 16;
  const withMinimum = (from: Term = term(2024, 1)) => {
    const registrationRules = zzRegistrationRules();
    for (const code of ['ZZT1', 'ZZT2']) registrationRules.set(code, { ...registrationRules.get(code)!, creditMinimum: { credits: MINIMUM, from } });
    return zzCurriculum({ registrationRules });
  };
  const TWELVE = [graded('ZZA1', 4, 8, term(2024, 1)), graded('ZZA2', 4, 7, term(2024, 1)), graded('ZZN1', 4, 9, term(2024, 1)), ungraded('ZZPE1', 2, 'pass', term(2024, 2))];
  const creditIssues = (terms: BoardTerm[], transcript: TranscriptEntry[] = TWELVE, rules = withMinimum()) =>
    check(terms, { rules, transcript, currentTerm: term(2024, 3) }).issues.filter((i) => i.code === 'registration_credits_below_minimum');

  it('reads the credits at registration and the coverage without building the whole degree audit', () => {
    vi.mocked(degreeAudit).mockClear();
    creditIssues([at(term(2025, 1), course('ZZB1')), at(term(2025, 2), course('ZZT1'))]);
    expect(degreeAudit).not.toHaveBeenCalled();
  });

  it('reports a course registered with fewer credits finished than the minimum, as a violation naming both figures', () => {
    expect(creditIssues([at(term(2025, 2), course('ZZT1'))])).toEqual([
      {
        code: 'registration_credits_below_minimum',
        kind: 'violation',
        term: term(2025, 2),
        position: 0,
        courseCode: 'ZZT1',
        requirementGroupId: null,
        combinedMinimumId: null,
        missingCourseCodes: [],
        offeredTermNumbers: [],
        credits: 12,
        limit: MINIMUM,
        requiredTerm: null,
        afterCourseCode: null,
        citation: 'Thông báo CTĐA 19/11/2026',
        message: 'ZZT1 in 2025–2026 term 2 is registered in 2025–2026 term 1, which needs 16 accumulated credits finished by 2024–2025 term 3; the plan has 12.',
      },
    ]);
  });

  it('counts courses the plan places before the registration term, and accepts exactly the minimum', () => {
    expect(creditIssues([at(term(2024, 3), course('ZZB1')), at(term(2025, 2), course('ZZT1'))])).toEqual([]);
  });

  it('does not count a course of the registration term itself: it is not finished when the student registers', () => {
    expect(creditIssues([at(term(2025, 1), course('ZZB1')), at(term(2025, 2), course('ZZT1'))]).map((i) => i.credits)).toEqual([12]);
  });

  it('counts a course in progress in an earlier term, as the plan assumes it passes', () => {
    expect(creditIssues([at(term(2025, 2), course('ZZT1'))], [...TWELVE, ungraded('ZZB1', 4, 'in_progress', term(2024, 3))])).toEqual([]);
  });

  it('counts neither a course outside the curriculum nor one that counts toward no total', () => {
    const outside = [...TWELVE, graded('ZZX9', 4, 9, term(2024, 2)), ungraded('ZZPE1', 2, 'pass', term(2024, 3))];
    expect(creditIssues([at(term(2025, 2), course('ZZT1'))], outside).map((i) => i.credits)).toEqual([12]);
  });

  it('checks nothing for a registration before the term the minimum applies from', () => {
    const fromLater = withMinimum(term(2025, 2));
    expect(creditIssues([at(term(2025, 2), course('ZZT1'))], TWELVE, fromLater)).toEqual([]);
    expect(creditIssues([at(term(2025, 3), course('ZZT1'))], TWELVE, fromLater).map((i) => i.credits)).toEqual([12]);
  });

  it('checks each course with a minimum on its own, and none without one', () => {
    const issues = creditIssues([at(term(2025, 2), course('ZZT1'), course('ZZC1')), at(term(2025, 3), course('ZZT2'))]);
    expect(issues.map((i) => [i.courseCode, i.credits])).toEqual([['ZZT1', 12], ['ZZT2', 12]]);
  });

  it('registers capstone 2 in the term of capstone 1, counting what is finished by the term before, never capstone 1 (Thắng, 9 Dec 2026, answer 3)', () => {
    const registrationRules = zzRegistrationRules();
    for (const code of ['ZZT2', 'ZZT3']) registrationRules.set(code, { ...registrationRules.get(code)!, creditMinimum: { credits: MINIMUM, from: term(2024, 1) } });
    const options = zzCurriculum().groups.map((g) => (g.id === 'tn' ? { ...g, options: [['ZZT1'], ['ZZT2', 'ZZT3']] } : g));
    const rules = zzCurriculum({ registrationRules, groups: options });
    const capstones = [at(term(2025, 2), course('ZZT2')), at(term(2025, 3), course('ZZT3'))];
    const below = creditIssues(capstones, TWELVE, rules).find((i) => i.courseCode === 'ZZT3');
    expect(below).toMatchObject({
      credits: 12,
      limit: MINIMUM,
      message: 'ZZT3 in 2025–2026 term 3 is registered in 2025–2026 term 2, which needs 16 accumulated credits finished by 2025–2026 term 1; the plan has 12.',
    });
    expect(creditIssues([at(term(2025, 1), course('ZZB1')), ...capstones], TWELVE, rules).map((i) => i.courseCode)).toEqual(['ZZT2']);
    const passedCapstone1 = [...TWELVE, graded('ZZT2', 5, 8, term(2024, 2))];
    expect(creditIssues([at(term(2025, 1), course('ZZT3'))], passedCapstone1, rules).map((i) => [i.courseCode, i.credits])).toEqual([['ZZT3', 12]]);
  });
});

describe('the table of plan issues', () => {
  it('explains every code to the API reference', () => {
    expect(PLAN_ISSUE_CODES.map((code) => PLAN_ISSUE_TABLE[code].explanation)).not.toContain('');
  });
});

describe('courseCodesOf', () => {
  it('lists the courses a board places, in board order, and never a slot', () => {
    expect(courseCodesOf([at(term(2025, 1), slot('b', 2), course('ZZA1')), at(term(2025, 2), course('ZZB1'))])).toEqual(['ZZA1', 'ZZB1']);
  });
});

describe('the planner counts of a plan check (#749)', () => {
  it('counts the issues placed in a term by kind, and leaves a requirement shortfall with no term out', () => {
    const at = term(2025, 1);
    expect(
      placedIssueCounts([
        { kind: 'violation', term: at },
        { kind: 'violation', term: at },
        { kind: 'flag', term: at },
        { kind: 'unknown', term: at },
        { kind: 'violation', term: null },
      ]),
    ).toEqual({ violation: 2, flag: 1, unknown: 1 });
    expect(placedIssueCounts([])).toEqual({ violation: 0, flag: 0, unknown: 0 });
  });

  it('counts the requirements an empty plan leaves short apart from the issues placed in a term', () => {
    const { issues } = check([]);
    expect(placedIssueCounts(issues)).toEqual({ violation: 0, flag: 0, unknown: 0 });
    expect(issues.length).toBeGreaterThan(0);
    expect(requirementsShort(issues)).toBe(issues.length);
    expect(requirementsShort(check(COMPLETE_PLAN).issues)).toBe(0);
  });
});
