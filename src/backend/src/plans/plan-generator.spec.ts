import { describe, expect, it } from 'vitest';
import type { CurriculumRules } from '../curriculum/curriculum-rules.js';
import { course, graded, group, term, ungraded, zzCurriculum, zzGraduatingTranscript, zzRegistrationRules } from '../rules/testing/fixtures.js';
import type { TranscriptEntry } from '../transcript/transcript-entry.js';
import { nextTerm } from '../terms/term.js';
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
    expect(selected(input({ coursesToAvoid: ['ZZAT1', 'ZZAT2', 'ZZAT3'] }))).toContain('ZZAT1:avoided_but_needed');
  });

  it('covers a gap with a course from a group that overflows into it before it overrides the courses to avoid', () => {
    const { items } = selectCourses(input({ coursesToAvoid: ['ZZC1', 'ZZC2', 'ZZC3'] }));
    expect(items.map((i) => i.placement.courseCode)).not.toEqual(expect.arrayContaining([expect.stringMatching(/^ZZC/)]));
    expect(items.find((i) => i.placement.courseCode === 'ZZAT2')?.reason).toEqual({ code: 'group_elective', courseCode: null, term: null, requirementGroupId: 'a-tc' });
    expect(generatePlan(input({ coursesToAvoid: ['ZZC1', 'ZZC2', 'ZZC3'] })).estimatedGraduationTerm).not.toBeNull();
  });

  it('ranks a course that needs an avoided prerequisite as avoided, so the avoid list is overridden once', () => {
    const planner = input({ coursesToAvoid: ['ZZT1', 'ZZT2'] }, { prerequisites: new Map([['ZZT3', ['ZZT2']]]) });
    const tn = selected(planner).filter((s) => s.startsWith('ZZT'));
    expect(tn).toEqual(['ZZT1:avoided_but_needed']);
  });

  it('marks a course to avoid that the engine still needs, naming the group it counts in', () => {
    const avoidedAll = input({ coursesToAvoid: ['ZZAT1', 'ZZAT2', 'ZZAT3'] });
    expect(selectCourses(avoidedAll).items.filter((i) => avoidedAll.goal.coursesToAvoid.includes(i.placement.courseCode!)).map((i) => i.reason)).toEqual([
      { code: 'avoided_but_needed', courseCode: null, term: null, requirementGroupId: 'a-tc' },
    ]);
  });

  it('reports a course to take that counts toward no group, that is passed or that is in progress, as left out', () => {
    const { leftOut } = selectCourses(input({ coursesToTake: ['ZZX9', 'ZZA1', 'ZZC2'] }, {}, [graded('ZZA1', 4, 8, term(2025, 1)), ungraded('ZZC2', 4, 'in_progress', CURRENT_TERM)]));
    expect(leftOut.map((l) => [l.courseCode, l.reason.code])).toEqual([
      ['ZZX9', 'not_in_curriculum'],
      ['ZZA1', 'already_passed'],
      ['ZZC2', 'already_in_progress'],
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

  describe('a group with graduation options (#449)', () => {
    const graduationOptions: Partial<CurriculumRules> = { groups: zzCurriculum().groups.map((g) => (g.id === 'tn' ? { ...g, options: [['ZZT1'], ['ZZT2', 'ZZT3']] } : g)) };
    const graduationCourses = (planner: PlannerInput) => selected(planner).filter((s) => s.startsWith('ZZT'));

    it('picks the thesis for a student who has started no option, as without options', () => {
      expect(graduationCourses(input({}, graduationOptions))).toEqual(['ZZT1:group_elective']);
    });

    it('completes a started capstone with capstone 2, not the thesis', () => {
      const capstone1 = [graded('ZZT2', 5, 8, term(2025, 3))];
      expect(graduationCourses(input({}, graduationOptions, capstone1))).toEqual(['ZZT3:group_elective']);
      expect(generatePlan(input({}, graduationOptions, capstone1)).estimatedGraduationTerm).not.toBeNull();
    });

    it('completes a capstone whose first course is in progress', () => {
      expect(graduationCourses(input({}, graduationOptions, [ungraded('ZZT2', 5, 'in_progress', CURRENT_TERM)]))).toEqual(['ZZT3:group_elective']);
    });

    it('picks the whole capstone for a goal that avoids the thesis, instead of forcing the thesis', () => {
      const avoidThesis = input({ coursesToAvoid: ['ZZT1'] }, graduationOptions);
      expect(graduationCourses(avoidThesis).sort()).toEqual(['ZZT2:group_elective', 'ZZT3:group_elective']);
      expect(generatePlan(avoidThesis).estimatedGraduationTerm).not.toBeNull();
    });

    it('picks the whole capstone when the thesis is swapped out, and never holds a slot a group with options cannot count', () => {
      const items = selectCourses(input({}, graduationOptions), new Set(['ZZT1'])).items;
      expect(items.filter((i) => i.placement.courseCode?.startsWith('ZZT')).map((i) => i.placement.courseCode).sort()).toEqual(['ZZT2', 'ZZT3']);
      expect(items.filter((i) => i.placement.kind === 'slot')).toEqual([]);
    });

    it('holds no slot for a group with options when no option can be completed', () => {
      const items = selectCourses(input({}, graduationOptions), new Set(['ZZT1', 'ZZT3'])).items;
      expect(items.filter((i) => i.placement.requirementGroupId === 'tn' || i.placement.courseCode?.startsWith('ZZT'))).toEqual([]);
    });
  });

  describe('registration rules (#449, ADR 0022)', () => {
    const FIRST_YEAR_COHORT = CURRENT_TERM.year;
    const rules: Partial<CurriculumRules> = { cohortYear: FIRST_YEAR_COHORT, registrationRules: zzRegistrationRules() };
    const termOf = (planner: PlannerInput, code: string) => generatePlan(planner).terms.find((t) => t.placements.some((p) => p.courseCode === code))?.term;

    it('never places a course before its earliest term for a first-year student, and the plan has no violation', () => {
      const planner = input({}, rules);
      expect(termOf(planner, 'ZZT1')).toEqual(term(FIRST_YEAR_COHORT + 1, 2));
      expect(termOf(planner, 'ZZB2')).toEqual(term(FIRST_YEAR_COHORT, 3));
      expect(violations(planner)).toEqual([]);
    });

    it('places capstone 2 in the term right after capstone 1', () => {
      const planner = input({ coursesToAvoid: ['ZZT1'] }, rules);
      expect([termOf(planner, 'ZZT2'), termOf(planner, 'ZZT3')]).toEqual([term(FIRST_YEAR_COHORT + 1, 2), term(FIRST_YEAR_COHORT + 1, 3)]);
      expect(violations(planner)).toEqual([]);
    });

    const withOptions: Partial<CurriculumRules> = {
      registrationRules: zzRegistrationRules(),
      groups: zzCurriculum().groups.map((g) => (g.id === 'tn' ? { ...g, options: [['ZZT1'], ['ZZT2', 'ZZT3']] } : g)),
    };

    it('completes a capstone whose first course is in progress with capstone 2 in the next term', () => {
      const planner = input({}, withOptions, [ungraded('ZZT2', 5, 'in_progress', CURRENT_TERM)]);
      expect(termOf(planner, 'ZZT3')).toEqual(nextTerm(CURRENT_TERM));
      expect(violations(planner)).toEqual([]);
    });

    it('waits with a course until the credits finished before its registration term reach the minimum, and the plan has no violation', () => {
      const registrationRules = zzRegistrationRules();
      registrationRules.set('ZZT1', { ...registrationRules.get('ZZT1')!, creditMinimum: { credits: 24, from: CURRENT_TERM } });
      const planner = input({ creditsPerTerm: 8 }, { cohortYear: FIRST_YEAR_COHORT, registrationRules });
      const without = input({ creditsPerTerm: 8 }, rules);
      expect(board(without)).toEqual(['2026-2: ZZA1 ZZA2', '2026-3: ZZN1 ZZPE1', '2027-1: ZZAT1 ZZB1', '2027-2: ZZT1', '2027-3: ZZB2 ZZC1']);
      expect(board(planner)).toEqual(['2026-2: ZZA1 ZZA2', '2026-3: ZZN1 ZZPE1', '2027-1: ZZAT1 ZZB1', '2027-2: ZZB2 ZZC1', '2028-1: ZZT1']);
      expect(violations(planner)).toEqual([]);
    });

    it('leaves capstone 2 out when the term right after capstone 1 is over, rather than place it in another term', () => {
      const planner = input({}, withOptions, [graded('ZZT2', 5, 8, term(CURRENT_TERM.year - 1, 3))]);
      expect(termOf(planner, 'ZZT3')).toBeUndefined();
      expect(generatePlan(planner).leftOut).toContainEqual(expect.objectContaining({ courseCode: 'ZZT3', reason: expect.objectContaining({ code: 'no_term_found' }) }));
    });
  });

  it('holds credits in a slot for a group no course left can cover', () => {
    const groups = zzCurriculum().groups.map((g) => (g.id === 'tn' ? group('tn', 'elective', 25, [course('ZZT1', 10), course('ZZT2', 5), course('ZZT3', 5)]) : g));
    expect(selected(input({}, { groups, totalCreditsMin: 53 }))).toContain('slot:tn:group_slot');
    expect(selectCourses(input({}, { groups, totalCreditsMin: 53 })).items.find((i) => i.placement.kind === 'slot')?.placement).toEqual({ kind: 'slot', courseCode: null, requirementGroupId: 'tn', credits: 5 });
  });

  it("holds more than one slot for a group short by more than one slot can hold, none above the engine's credit cap", () => {
    const groups = zzCurriculum().groups.map((g) => (g.id === 'tn' ? group('tn', 'elective', 70, [course('ZZT1', 10), course('ZZT2', 5), course('ZZT3', 5)]) : g));
    expect(selectCourses(input({}, { groups })).items.filter((i) => i.placement.kind === 'slot').map((i) => i.credits)).toEqual([22, 22, 6]);
    expect(generatePlan(input({}, { groups })).leftOut).toEqual([]);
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

  it('orders the courses in progress by code, whatever the order of the transcript rows', () => {
    const plan = generatePlan(input({}, {}, [ungraded('ZZB1', 4, 'in_progress', CURRENT_TERM), ungraded('ZZA1', 4, 'in_progress', CURRENT_TERM)]));
    expect(plan.terms[0]!.placements.map((p) => p.courseCode)).toEqual(['ZZA1', 'ZZB1']);
  });

  it('keeps a course in progress in an earlier term off the plan, assumed passed, and asks for the transcript to be updated', () => {
    const plan = generatePlan(input({}, {}, [ungraded('ZZA1', 4, 'in_progress', term(2025, 1))]));
    expect(plan.terms.map((t) => t.term)).not.toContainEqual(term(2025, 1));
    expect(plan.terms.flatMap((t) => t.placements.map((p) => p.courseCode))).not.toContain('ZZA1');
    expect(plan.leftOut).toEqual([{ reason: { code: 'in_progress_in_earlier_term', courseCode: null, term: term(2025, 1), requirementGroupId: null }, courseCode: 'ZZA1', requirementGroupId: null }]);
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

  it('estimates graduation in the last term of the plan, and reports a target it misses with the load that blocks it and the courses placed after it', () => {
    const plan = generatePlan(input({ targetGraduationTerm: term(2026, 2) }));
    expect(plan.estimatedGraduationTerm).toEqual(term(2026, 3));
    expect(plan.goalNotMet).toEqual([{ code: 'target_not_reachable', term: term(2026, 2), limit: 22, citation: 'QĐ 1175/QĐ-KHTN Điều 7.2', courseCodes: ['ZZT1', 'ZZB2', 'ZZC1'] }]);
    expect(generatePlan(input({ targetGraduationTerm: term(2026, 3) })).goalNotMet).toEqual([]);
  });

  it("names the goal's own load, with no citation, when that load keeps the target out of reach", () => {
    expect(generatePlan(input({ targetGraduationTerm: term(2027, 1), creditsPerTerm: 12 })).goalNotMet).toEqual([
      { code: 'target_not_reachable', term: term(2027, 1), limit: 12, citation: null, courseCodes: expect.any(Array) },
    ]);
  });

  it("reports credits per term above the engine's cap, citing it", () => {
    expect(generatePlan(input({ creditsPerTerm: 30 })).goalNotMet).toEqual([{ code: 'credits_per_term_above_cap', term: term(2026, 2), limit: 22, citation: 'QĐ 1175/QĐ-KHTN Điều 7.2', courseCodes: [] }]);
  });

  it("reports credits per term below the engine's minimum, citing it, and keeps to the goal's load", () => {
    const plan = generatePlan(input({ creditsPerTerm: 5 }));
    expect(plan.goalNotMet).toEqual([{ code: 'credits_per_term_below_minimum', term: term(2026, 2), limit: 9, citation: 'CV 1856/KHTN-ĐT, QĐ 3087/QĐ-KHTN Điều 7.6.a', courseCodes: [] }]);
    expect(plan.check.terms.every((t) => t.credits <= 10)).toBe(true);
  });

  it('reports a plan that reaches no graduation within its length, with the courses no term took', () => {
    const plan = generatePlan(input({}, { offeringTerms: new Map([['ZZA1', []]]) }));
    expect(plan.estimatedGraduationTerm).toBeNull();
    expect(plan.goalNotMet).toEqual([{ code: 'graduation_not_reached', term: null, limit: 30, citation: 'ADR 0014', courseCodes: ['ZZA1'] }]);
  });

  describe('the internship term of the goal (#449, ADR 0022)', () => {
    const FIRST_YEAR_COHORT = CURRENT_TERM.year;
    const rules: Partial<CurriculumRules> = { cohortYear: FIRST_YEAR_COHORT, registrationRules: zzRegistrationRules() };
    const INTERNSHIP_EARLIEST = term(FIRST_YEAR_COHORT, 3);
    const placementOf = (planner: PlannerInput, code: string) =>
      generatePlan(planner)
        .terms.flatMap((t) => t.placements.map((p) => ({ term: t.term, ...p })))
        .find((p) => p.courseCode === code);
    const leftOutOf = (planner: PlannerInput) => generatePlan(planner).leftOut.filter((l) => l.reason.code !== 'no_term_found');

    it('places the internship course in the goal’s term, with its own reason, and the plan has no violation', () => {
      const planner = input({ internshipTerm: term(FIRST_YEAR_COHORT + 1, 3) }, rules);
      expect(placementOf(planner, 'ZZB2')).toMatchObject({
        term: term(FIRST_YEAR_COHORT + 1, 3),
        reason: { code: 'internship', courseCode: 'ZZB2', term: term(FIRST_YEAR_COHORT + 1, 3), requirementGroupId: 'b' },
      });
      expect(leftOutOf(planner)).toEqual([]);
      expect(violations(planner)).toEqual([]);
    });

    it('fills the internship term with other courses up to the load', () => {
      const plan = generatePlan(input({ internshipTerm: INTERNSHIP_EARLIEST, creditsPerTerm: 12 }, rules));
      const internshipTerm = plan.check.terms.find((t) => t.term.year === INTERNSHIP_EARLIEST.year && t.term.number === INTERNSHIP_EARLIEST.number)!;
      expect(plan.terms.find((t) => t.term.number === INTERNSHIP_EARLIEST.number && t.term.year === INTERNSHIP_EARLIEST.year)!.placements.length).toBeGreaterThan(1);
      expect(internshipTerm.credits).toBeLessThanOrEqual(12);
    });

    it('leaves the internship out before its earliest term, naming that term', () => {
      expect(leftOutOf(input({ internshipTerm: term(FIRST_YEAR_COHORT, 2) }, rules))).toEqual([
        { reason: { code: 'internship_before_earliest_term', courseCode: null, term: INTERNSHIP_EARLIEST, requirementGroupId: null }, courseCode: 'ZZB2', requirementGroupId: null },
      ]);
    });

    it('leaves the internship out in a term the course is not offered in, naming the goal’s term', () => {
      const notInTerm3 = { ...rules, offeringTerms: new Map([['ZZB2', [1, 2] as const]]) } as Partial<CurriculumRules>;
      expect(leftOutOf(input({ internshipTerm: INTERNSHIP_EARLIEST }, notInTerm3))).toEqual([
        { reason: { code: 'internship_term_not_allowed', courseCode: null, term: INTERNSHIP_EARLIEST, requirementGroupId: null }, courseCode: 'ZZB2', requirementGroupId: null },
      ]);
    });

    it('never picks the internship course as an elective when the goal plans no internship', () => {
      expect(placementOf(input({ internshipTerm: null, coursesToAvoid: ['ZZB1'] }, rules), 'ZZB2')?.reason.code).toBe('group_elective');
      const planner = input({ internshipTerm: 'none', coursesToAvoid: ['ZZB1'] }, rules);
      expect(placementOf(planner, 'ZZB2')).toBeUndefined();
      expect(placementOf(planner, 'ZZB1')?.reason.code).toBe('avoided_but_needed');
      expect(leftOutOf(planner)).toEqual([]);
      expect(violations(planner)).toEqual([]);
    });

    it('reports an internship course already passed or in progress instead of placing it again', () => {
      expect(leftOutOf(input({ internshipTerm: INTERNSHIP_EARLIEST }, rules, [graded('ZZB2', 4, 8, term(FIRST_YEAR_COHORT - 1, 3))]))).toEqual([
        { reason: { code: 'already_passed', courseCode: null, term: null, requirementGroupId: null }, courseCode: 'ZZB2', requirementGroupId: null },
      ]);
      expect(leftOutOf(input({ internshipTerm: INTERNSHIP_EARLIEST }, rules, [ungraded('ZZB2', 4, 'in_progress', CURRENT_TERM)])).map((l) => l.reason.code)).toEqual(['already_in_progress']);
    });

    it('decides the internship course once, by the goal’s term, even when the goal also lists it among the courses to take', () => {
      const passed = [graded('ZZB2', 4, 8, term(FIRST_YEAR_COHORT - 1, 3))];
      expect(leftOutOf(input({ internshipTerm: INTERNSHIP_EARLIEST, coursesToTake: ['ZZB2'] }, rules, passed)).map((l) => [l.reason.code, l.courseCode])).toEqual([['already_passed', 'ZZB2']]);
      const tooEarly = input({ internshipTerm: term(FIRST_YEAR_COHORT, 2), coursesToTake: ['ZZB2'] }, rules);
      expect(leftOutOf(tooEarly).map((l) => [l.reason.code, l.courseCode])).toEqual([['internship_before_earliest_term', 'ZZB2']]);
      expect(placementOf(tooEarly, 'ZZB2')).toBeUndefined();
      expect(placementOf(input({ internshipTerm: term(FIRST_YEAR_COHORT, 2) }, rules), 'ZZB2')).toBeUndefined();
    });

    it('names the goal’s term when the curriculum records no internship course', () => {
      expect(leftOutOf(input({ internshipTerm: term(2027, 3) }))).toEqual([
        { reason: { code: 'internship_not_recorded', courseCode: null, term: term(2027, 3), requirementGroupId: null }, courseCode: null, requirementGroupId: null },
      ]);
      expect(leftOutOf(input({ internshipTerm: 'none' }))).toEqual([]);
    });
  });

  it('plans nothing for a student who has covered every requirement, and estimates graduation at the last recorded term', () => {
    const plan = generatePlan(input({}, {}, zzGraduatingTranscript()));
    expect([plan.terms, plan.estimatedGraduationTerm, plan.leftOut]).toEqual([[], term(2025, 1), []]);
  });

  it('replaces an elective no term of the plan offers with another course the engine counts, and lists it', () => {
    const plan = generatePlan(input({}, { offeringTerms: new Map([['ZZT1', []]]) }));
    expect(plan.terms.flatMap((t) => t.placements.map((p) => p.courseCode))).toEqual(expect.arrayContaining(['ZZT2', 'ZZT3']));
    expect(plan.estimatedGraduationTerm).not.toBeNull();
    expect(plan.leftOut).toEqual([{ reason: { code: 'no_term_found', courseCode: null, term: null, requirementGroupId: null }, courseCode: 'ZZT1', requirementGroupId: null }]);
    expect(plan.goalNotMet).toEqual([]);
  });
});
