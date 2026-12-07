import { describe, expect, it } from 'vitest';
import type { CurriculumRules } from '../curriculum/curriculum-rules.js';
import { course, graded, group, term, ungraded, zzCurriculum, zzGraduatingTranscript } from '../rules/testing/fixtures.js';
import type { TranscriptEntry } from '../transcript/transcript-entry.js';
import { generatePlan, type PlannerInput, type PlanningGoal, placeCourses, selectCourses } from './plan-generator.js';

const CURRENT_TERM = term(2026, 1);
const NO_GOAL: PlanningGoal = { targetGraduationTerm: null, creditsPerTerm: null, internshipTerm: null, coursesToTake: [], coursesToAvoid: [] };

const input = (goal: Partial<PlanningGoal> = {}, rules: Partial<CurriculumRules> = {}, transcript: TranscriptEntry[] = []): PlannerInput => ({
  rules: zzCurriculum(rules),
  transcript,
  currentTerm: CURRENT_TERM,
  goal: { ...NO_GOAL, ...goal },
});

const selected = (planner: PlannerInput) => selectCourses(planner).items.map((i) => `${i.placement.courseCode ?? `slot:${i.placement.requirementGroupId}`}:${i.reason.code}`);
const board = (planner: PlannerInput) => generatePlan(planner).terms.map((t) => `${t.term.year}-${t.term.number}: ${t.placements.map((p) => p.courseCode ?? `slot ${p.credits}`).join(' ')}`);
const violations = (planner: PlannerInput) => generatePlan(planner).check.issues.filter((i) => i.kind === 'violation');

describe('selectCourses', () => {
  it('takes every compulsory course left in curriculum order, then the electives the engine reports short, until every group, combined minimum and the total are covered', () => {
    expect(selected(input())).toEqual([
      'ZZA1:compulsory',
      'ZZA2:compulsory',
      'ZZN1:compulsory',
      'ZZPE1:compulsory',
      'ZZAT1:group_elective',
      'ZZB1:group_elective',
      'ZZT1:group_elective',
      'ZZB2:group_elective',
      'ZZC1:group_elective',
    ]);
  });

  it('leaves out what the transcript shows passed or in progress', () => {
    const transcript = [graded('ZZA1', 4, 8, term(2025, 1)), ungraded('ZZB1', 4, 'in_progress', CURRENT_TERM)];
    expect(selected(input({}, {}, transcript))).not.toEqual(expect.arrayContaining([expect.stringMatching(/^ZZA1|^ZZB1/)]));
  });

  it('takes a failed compulsory course again', () => {
    expect(selected(input({}, {}, [graded('ZZA1', 4, 3, term(2025, 1))]))).toContain('ZZA1:compulsory');
  });

  it('takes the courses to take first among the electives, and picks fewer electives when they cover a group', () => {
    expect(selected(input({ coursesToTake: ['ZZC3'] }))).toEqual(['ZZA1:compulsory', 'ZZA2:compulsory', 'ZZN1:compulsory', 'ZZPE1:compulsory', 'ZZC3:chosen_elective', 'ZZAT1:group_elective', 'ZZB1:group_elective', 'ZZT1:group_elective', 'ZZB2:group_elective']);
  });

  it('skips the courses to avoid, unless a group cannot be filled without them, and places an avoided compulsory course anyway', () => {
    expect(selected(input({ coursesToAvoid: ['ZZAT1', 'ZZA1'] }))).toEqual(expect.arrayContaining(['ZZA1:compulsory', 'ZZAT2:group_elective']));
    expect(selected(input({ coursesToAvoid: ['ZZAT1', 'ZZAT2', 'ZZAT3'] }))).toContain('ZZAT1:group_elective');
  });

  it('reports a course to take that counts toward no group, or that is passed, as left out', () => {
    const { leftOut } = selectCourses(input({ coursesToTake: ['ZZX9', 'ZZA1'] }, {}, [graded('ZZA1', 4, 8, term(2025, 1))]));
    expect(leftOut.map((l) => [l.courseCode, l.reason.code])).toEqual([
      ['ZZX9', 'not_in_curriculum'],
      ['ZZA1', 'already_passed'],
    ]);
  });

  it("orders electives that need nothing more before them first, and adds a course's prerequisite even when it is to be avoided", () => {
    const prerequisites = new Map([['ZZT3', ['ZZT2']]]);
    expect(selected(input({ coursesToAvoid: ['ZZT1'] }, { prerequisites }))).toEqual(expect.arrayContaining(['ZZT2:group_elective', 'ZZT3:group_elective']));
    const withPrerequisite = selectCourses(input({ coursesToTake: ['ZZT3'], coursesToAvoid: ['ZZT2'] }, { prerequisites })).items;
    const zzT2 = withPrerequisite.find((i) => i.placement.courseCode === 'ZZT2')!;
    expect(zzT2.reason).toEqual({ code: 'prerequisite', courseCode: 'ZZT3', term: null, requirementGroupId: null });
    expect(withPrerequisite.indexOf(zzT2)).toBeLessThan(withPrerequisite.findIndex((i) => i.placement.courseCode === 'ZZT3'));
  });

  it('holds credits in a slot for a group no course left can cover', () => {
    const groups = zzCurriculum().groups.map((g) => (g.id === 'tn' ? group('tn', 'elective', 25, [course('ZZT1', 10), course('ZZT2', 5), course('ZZT3', 5)]) : g));
    expect(selected(input({}, { groups, totalCreditsMin: 53 }))).toContain('slot:tn:group_slot');
    expect(selectCourses(input({}, { groups, totalCreditsMin: 53 })).items.find((i) => i.placement.kind === 'slot')?.placement).toEqual({ kind: 'slot', courseCode: null, requirementGroupId: 'tn', credits: 5 });
  });
});

describe('placeCourses', () => {
  it('fills each term from the next one, in order, up to the credit cap of the training type', () => {
    expect(board(input())).toEqual(['2026-2: ZZA1 ZZA2 ZZN1 ZZPE1 ZZAT1 ZZB1', '2026-3: ZZT1 ZZB2 ZZC1']);
  });

  it('keeps to the credits per term of the goal, and gives a course larger than the goal a term of its own within the cap', () => {
    expect(board(input({ creditsPerTerm: 8 }))).toEqual(['2026-2: ZZA1 ZZA2', '2026-3: ZZN1 ZZPE1', '2027-1: ZZAT1 ZZB1', '2027-2: ZZT1', '2027-3: ZZB2 ZZC1']);
  });

  it('keeps courses in progress in their term and plans after it', () => {
    const planner = input({}, {}, [ungraded('ZZA1', 4, 'in_progress', CURRENT_TERM)]);
    const plan = generatePlan(planner);
    expect(plan.terms[0]).toEqual({
      term: CURRENT_TERM,
      placements: [{ kind: 'course', courseCode: 'ZZA1', requirementGroupId: null, credits: null, reason: { code: 'in_progress', courseCode: null, term: null, requirementGroupId: 'a-bb' } }],
    });
    expect(plan.terms[1]!.term).toEqual(term(2026, 2));
  });

  it('places a prerequisite ahead of the course that needs it, and the course only in a later term, as the engine allows', () => {
    expect(board(input({ coursesToTake: ['ZZT3'], coursesToAvoid: ['ZZT1'] }, { prerequisites: new Map([['ZZT3', ['ZZT2']]]) }))).toEqual([
      '2026-2: ZZA1 ZZA2 ZZN1 ZZPE1 ZZT2',
      '2026-3: ZZT3 ZZAT1 ZZB1 ZZB2 ZZC1',
    ]);
  });

  it('places a course only in a term the engine says it is offered in', () => {
    expect(board(input({}, { offeringTerms: new Map([['ZZT1', [1]]]) }))).toEqual(['2026-2: ZZA1 ZZA2 ZZN1 ZZPE1 ZZAT1 ZZB1', '2026-3: ZZB2 ZZC1', '2027-1: ZZT1']);
  });

  it('returns what no term takes', () => {
    const planner = input({}, { offeringTerms: new Map([['ZZT1', []]]) });
    expect(placeCourses(planner, selectCourses(planner).items).unplaced.map((i) => i.placement.courseCode)).toEqual(['ZZT1']);
  });
});

describe('generatePlan', () => {
  it.each<[string, PlannerInput]>([
    ['a new student', input()],
    ['a student with courses in progress and a failed course', input({}, {}, [graded('ZZA1', 4, 3, term(2025, 3)), ungraded('ZZB1', 4, 'in_progress', CURRENT_TERM)])],
    ['a light load', input({ creditsPerTerm: 8 })],
    ['courses to take and to avoid', input({ coursesToTake: ['ZZC3', 'ZZT3'], coursesToAvoid: ['ZZA1', 'ZZT2'] }, { prerequisites: new Map([['ZZT3', ['ZZT2']]]) })],
  ])('leaves the engine no violation to report for %s', (_, planner) => {
    expect(violations(planner)).toEqual([]);
  });

  it('gives the same plan for the same input', () => {
    const planner = input({ coursesToTake: ['ZZC3'], coursesToAvoid: ['ZZAT1'], creditsPerTerm: 12 });
    expect(generatePlan(planner)).toEqual(generatePlan(planner));
  });

  it('estimates graduation in the last term of the plan, and reports a target it misses with the courses placed after it', () => {
    const plan = generatePlan(input({ targetGraduationTerm: term(2026, 2) }));
    expect(plan.estimatedGraduationTerm).toEqual(term(2026, 3));
    expect(plan.goalNotMet).toEqual([{ code: 'target_not_reachable', term: term(2026, 2), limit: null, citation: null, courseCodes: ['ZZT1', 'ZZB2', 'ZZC1'] }]);
    expect(generatePlan(input({ targetGraduationTerm: term(2026, 3) })).goalNotMet).toEqual([]);
  });

  it("reports credits per term above the engine's cap, citing it", () => {
    expect(generatePlan(input({ creditsPerTerm: 30 })).goalNotMet).toEqual([{ code: 'credits_per_term_above_cap', term: term(2026, 2), limit: 22, citation: 'QĐ 1175/QĐ-KHTN Điều 7.2', courseCodes: [] }]);
  });

  it('leaves the internship out, naming its term, until its rule is decided', () => {
    expect(generatePlan(input({ internshipTerm: term(2027, 3) })).leftOut).toEqual([
      { reason: { code: 'internship_rule_not_decided', courseCode: null, term: term(2027, 3), requirementGroupId: null }, courseCode: null, requirementGroupId: null },
    ]);
    expect(generatePlan(input({ internshipTerm: 'none' })).leftOut).toEqual([]);
  });

  it('plans nothing for a student who has covered every requirement, and estimates graduation at the last recorded term', () => {
    const plan = generatePlan(input({}, {}, zzGraduatingTranscript()));
    expect([plan.terms, plan.estimatedGraduationTerm, plan.leftOut]).toEqual([[], term(2025, 1), []]);
  });

  it('gives no estimate and lists the course when no term takes it', () => {
    const plan = generatePlan(input({}, { offeringTerms: new Map([['ZZT1', []]]) }));
    expect(plan.estimatedGraduationTerm).toBeNull();
    expect(plan.leftOut).toEqual([{ reason: { code: 'no_term_found', courseCode: null, term: null, requirementGroupId: null }, courseCode: 'ZZT1', requirementGroupId: null }]);
  });
});
