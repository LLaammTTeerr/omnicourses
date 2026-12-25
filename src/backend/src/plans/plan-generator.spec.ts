import { describe, expect, it } from 'vitest';
import type { CourseRegistrationRule, CurriculumRules } from '../curriculum/curriculum-rules.js';
import { course, graded, group, term, ungraded, zzCurriculum, zzGraduatingTranscript, zzRegistrationRules } from '../rules/testing/fixtures.js';
import type { TranscriptEntry } from '../transcript/transcript-entry.js';
import { nextTerm } from '../terms/term.js';
import { MAX_BOARD_TERMS, MAX_TERM_PLACEMENTS } from './plan-board.js';
import type { GoalNotMetDto } from './plan-generator.dto.js';
import { generatePlan, type PlannerInput, type PlanningGoal, placeCourses, selectCourses } from './plan-generator.js';
import { MAX_SLOT_CREDITS } from './plans.dto.js';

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
const reasons = (planner: PlannerInput, excluded?: ReadonlySet<string>) =>
  selectCourses(planner, excluded).items.map((i) => [i.placement.courseCode ?? `slot:${i.placement.requirementGroupId}`, i.reason.code, i.reason.courseCode, i.reason.requirementGroupId]);
const placedCodes = (planner: PlannerInput) => generatePlan(planner).terms.flatMap((t) => t.placements.map((p) => p.courseCode));
const thesisShortBy5: Partial<CurriculumRules> = {
  groups: zzCurriculum().groups.map((g) => (g.id === 'tn' ? group('tn', 'elective', 25, [course('ZZT1', 10), course('ZZT2', 5), course('ZZT3', 5)]) : g)),
  totalCreditsMin: 53,
};
const thesisOf = (credits: number): Partial<CurriculumRules> => ({ groups: zzCurriculum().groups.map((g) => (g.id === 'tn' ? group('tn', 'elective', 10, [course('ZZT1', credits)]) : g)), totalCreditsMin: 28 + credits });
const unmet = (goal: Partial<GoalNotMetDto>) => ({ term: null, limit: null, citation: null, courseCodes: [], suggestedCreditsPerTerm: null, blockingRules: [], internshipTerm: null, ...goal });
const internshipOnly = (code: string): Map<string, CourseRegistrationRule> => new Map([[code, { earliest: null, creditMinimum: null, isInternship: true, directlyAfter: null }]]);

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

    it('prefers an option that needs nothing more before it to one whose course waits for a prerequisite', () => {
      const waitingCapstone: Partial<CurriculumRules> = {
        groups: zzCurriculum().groups.map((g) => (g.id === 'tn' ? { ...g, options: [['ZZT2', 'ZZT3'], ['ZZT1']] } : g)),
        prerequisites: new Map([['ZZT3', ['ZZC3']]]),
      };
      expect(graduationCourses(input({}, waitingCapstone))).toEqual(['ZZT1:group_elective']);
    });

    it('ranks an option with the gap’s own courses when one of its courses counts in the gap’s group', () => {
      const crossListed: Partial<CurriculumRules> = { groups: zzCurriculum().groups.map((g) => (g.id === 'tn' ? { ...g, options: [['ZZT2', 'ZZC3'], ['ZZT1']] } : g)) };
      expect(graduationCourses(input({}, crossListed))).toEqual(['ZZT3:group_elective', 'ZZT2:group_elective']);
    });

    it('finishes a started option before an option that only shares a course with it', () => {
      const sharedCourse: Partial<CurriculumRules> = { groups: zzCurriculum().groups.map((g) => (g.id === 'tn' ? { ...g, options: [['ZZT3', 'ZZT1'], ['ZZT2', 'ZZT3']] } : g)) };
      expect(graduationCourses(input({}, sharedCourse, [graded('ZZT2', 5, 8, term(2025, 3))]))).toEqual(['ZZT3:group_elective']);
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

    it('places a capstone 2 with no recorded prerequisite in its turn among the courses when the plan takes no capstone 1', () => {
      expect(board(input({ coursesToTake: ['ZZT3'] }, { registrationRules: zzRegistrationRules() }))).toEqual(['2026-2: ZZA1 ZZA2 ZZN1 ZZPE1 ZZT3', '2026-3: ZZAT1 ZZB1 ZZT1 ZZB2', '2027-1: ZZC1']);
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

  it('names the group each compulsory course, course to take and slot counts toward, and puts the slots after the courses', () => {
    expect(reasons(input({ coursesToTake: ['ZZC3'] }, thesisShortBy5))).toEqual([
      ['ZZA1', 'compulsory', null, 'a-bb'],
      ['ZZA2', 'compulsory', null, 'a-bb'],
      ['ZZN1', 'compulsory', null, 'non'],
      ['ZZPE1', 'compulsory', null, 'non'],
      ['ZZC3', 'chosen_elective', null, 'c'],
      ['ZZAT1', 'group_elective', null, 'a-tc'],
      ['ZZB1', 'group_elective', null, 'b'],
      ['ZZT1', 'group_elective', null, 'tn'],
      ['ZZT2', 'group_elective', null, 'tn'],
      ['ZZT3', 'group_elective', null, 'tn'],
      ['ZZB2', 'group_elective', null, 'b'],
      ['slot:tn', 'group_slot', null, 'tn'],
    ]);
  });

  it('chooses a compulsory course listed in two groups once, for the group the engine counts it in', () => {
    const groups = zzCurriculum().groups.map((g) => (g.id === 'non' ? { ...g, courses: [...g.courses, course('ZZA1', 4)] } : g));
    expect(reasons(input({}, { groups })).filter(([code]) => code === 'ZZA1')).toEqual([['ZZA1', 'compulsory', null, 'a-bb']]);
  });

  it('chooses a course to take that is the internship course when the goal plans no internship term', () => {
    expect(reasons(input({ coursesToTake: ['ZZB2'] }, { registrationRules: zzRegistrationRules() })).filter(([code]) => code === 'ZZB2')).toEqual([['ZZB2', 'chosen_elective', null, 'b']]);
  });

  it('chooses the other courses to take when the goal plans an internship term', () => {
    const planner = input({ internshipTerm: term(2027, 3), coursesToTake: ['ZZC3'] }, { registrationRules: zzRegistrationRules() });
    expect(reasons(planner).filter(([code]) => code === 'ZZC3')).toEqual([['ZZC3', 'chosen_elective', null, 'c']]);
  });

  it('adds no course that leaves the gap it was picked for as short as before', () => {
    const graduationOptions: Partial<CurriculumRules> = { groups: zzCurriculum().groups.map((g) => (g.id === 'tn' ? { ...g, options: [['ZZT1'], ['ZZT2', 'ZZT3']] } : g)) };
    expect(selectCourses(input({}, graduationOptions), new Set(['ZZT1', 'ZZT3'])).items.map((i) => i.placement.courseCode)).toEqual([
      'ZZA1',
      'ZZA2',
      'ZZN1',
      'ZZPE1',
      'ZZAT1',
      'ZZB1',
      'ZZB2',
      'ZZC1',
      'ZZAT2',
      'ZZAT3',
      'ZZC2',
    ]);
  });

  it('adds electives until the cohort total is covered, then holds a slot in the first elective group for what no course left can cover', () => {
    expect(selected(input({}, { totalCreditsMin: 46 })).slice(-2)).toEqual(['ZZAT2:group_elective', 'ZZAT3:group_elective']);
    expect(selectCourses(input({}, { totalCreditsMin: 100 })).items.filter((i) => i.placement.kind === 'slot').map((i) => [i.placement.requirementGroupId, i.credits])).toEqual([
      ['a-tc', 22],
      ['a-tc', 14],
    ]);
  });

  it('holds a slot for a combined minimum only in an elective group', () => {
    const combinedMinimums = [{ id: 'all', name: 'A + C', creditsMin: 60, officialNotes: null, groupIds: ['a-bb', 'c'] }];
    expect(selectCourses(input({}, { combinedMinimums })).items.filter((i) => i.placement.kind === 'slot').map((i) => i.placement.requirementGroupId)).toEqual(['c', 'c']);
  });

  it('covers each combined minimum by its own remaining credits', () => {
    const combinedMinimums = [...zzCurriculum().combinedMinimums, { id: 'ac', name: 'A + C', creditsMin: 16, officialNotes: null, groupIds: ['a-tc', 'c'] }];
    expect(selected(input({}, { combinedMinimums })).slice(-2)).toEqual(['ZZAT2:group_elective', 'ZZAT3:group_elective']);
  });

  it('finishes a started graduation option with the course left in it, keeping the reason of the course to take', () => {
    const graduationOptions: Partial<CurriculumRules> = { groups: zzCurriculum().groups.map((g) => (g.id === 'tn' ? { ...g, options: [['ZZT1'], ['ZZT2', 'ZZT3']] } : g)) };
    expect(reasons(input({ coursesToTake: ['ZZT2'] }, graduationOptions)).filter(([code]) => `${code}`.startsWith('ZZT'))).toEqual([
      ['ZZT2', 'chosen_elective', null, 'tn'],
      ['ZZT3', 'group_elective', null, 'tn'],
    ]);
  });

  it('ranks an elective whose prerequisites are passed or chosen with the electives that need nothing more', () => {
    const prerequisites = new Map([['ZZAT1', ['ZZA1', 'ZZA2']]]);
    expect(selected(input({}, { prerequisites }, [graded('ZZA1', 4, 8, term(2025, 1))])).filter((s) => s.startsWith('ZZAT'))).toEqual(['ZZAT1:group_elective']);
  });

  it('ranks an elective that would pull in a prerequisite after one that needs nothing more', () => {
    expect(selected(input({}, { prerequisites: new Map([['ZZAT1', ['ZZC3']]]) })).filter((s) => s.startsWith('ZZAT'))).toEqual(['ZZAT2:group_elective']);
  });

  it('adds a prerequisite two chosen courses share once, ahead of the first, and none the transcript shows passed', () => {
    const prerequisites = new Map([
      ['ZZC3', ['ZZC2']],
      ['ZZT1', ['ZZC2']],
    ]);
    expect(selected(input({ coursesToTake: ['ZZC3', 'ZZT1'] }, { prerequisites })).slice(4, 7)).toEqual(['ZZC2:prerequisite', 'ZZC3:chosen_elective', 'ZZT1:chosen_elective']);
    expect(selected(input({ coursesToTake: ['ZZC3', 'ZZT1'] }, { prerequisites }, [graded('ZZC2', 4, 8, term(2025, 1))]))).not.toContain('ZZC2:prerequisite');
  });

  it(`holds slots of at most ${MAX_SLOT_CREDITS} credits for a curriculum with no training type`, () => {
    const groups = zzCurriculum().groups.map((g) => (g.id === 'tn' ? group('tn', 'elective', 70, [course('ZZT1', 10), course('ZZT2', 5), course('ZZT3', 5)]) : g));
    expect(selectCourses(input({}, { groups, trainingType: null })).items.filter((i) => i.placement.kind === 'slot').map((i) => i.credits)).toEqual([MAX_SLOT_CREDITS, 20]);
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

  it('orders the courses in progress by code when the transcript lists them in order too', () => {
    const plan = generatePlan(input({}, {}, [ungraded('ZZA1', 4, 'in_progress', CURRENT_TERM), ungraded('ZZB1', 4, 'in_progress', CURRENT_TERM)]));
    expect(plan.terms[0]!.placements.map((p) => p.courseCode)).toEqual(['ZZA1', 'ZZB1']);
  });

  it('keeps a course in progress in the latest term the transcript records it in', () => {
    const plan = generatePlan(input({}, {}, [ungraded('ZZA1', 4, 'in_progress', CURRENT_TERM), ungraded('ZZA1', 4, 'in_progress', term(2025, 1))]));
    expect(plan.terms[0]!.placements.map((p) => p.courseCode)).toEqual(['ZZA1']);
    expect([plan.terms[0]!.term, plan.leftOut]).toEqual([CURRENT_TERM, []]);
  });

  it('keeps off the plan a course in progress in an earlier term that a later grade settles', () => {
    expect(generatePlan(input({}, {}, [ungraded('ZZA1', 4, 'in_progress', term(2025, 1)), graded('ZZA1', 4, 8, term(2025, 2))])).leftOut).toEqual([]);
  });

  it('keeps courses in progress in later terms in their own terms and plans after the last', () => {
    const later = nextTerm(CURRENT_TERM);
    expect(board(input({}, {}, [ungraded('ZZA1', 4, 'in_progress', CURRENT_TERM), ungraded('ZZB1', 4, 'in_progress', later)]))).toEqual([
      '2026-1: ZZA1',
      '2026-2: ZZB1',
      '2026-3: ZZA2 ZZN1 ZZPE1 ZZAT1 ZZB2 ZZC1',
      '2027-1: ZZT1',
    ]);
    expect(board(input({}, {}, [ungraded('ZZB1', 4, 'in_progress', later)]))).toEqual(['2026-2: ZZB1', '2026-3: ZZA1 ZZA2 ZZN1 ZZPE1 ZZAT1 ZZB2', '2027-1: ZZT1 ZZC1']);
  });

  it('places slots with the courses, never holding a course back for a slot not yet placed', () => {
    expect(board(input({ creditsPerTerm: 12 }, thesisShortBy5))).toEqual([
      '2026-2: ZZA1 ZZA2 ZZN1',
      '2026-3: ZZPE1 ZZAT1 ZZB1',
      '2027-1: ZZT1',
      '2027-2: ZZT2 ZZT3',
      '2027-3: ZZB2 ZZC1',
      '2028-1: slot 5',
    ]);
  });

  it('places capstone 2 only in the term right after capstone 1 is planned, and leaves it out when that term does not offer it', () => {
    const planner = input({ coursesToAvoid: ['ZZT1'] }, { registrationRules: zzRegistrationRules(), offeringTerms: new Map([['ZZT3', [2]]]) });
    expect(board(planner)).toEqual(['2026-2: ZZA1 ZZA2 ZZN1 ZZPE1 ZZAT1 ZZB1', '2026-3: ZZT2 ZZB2 ZZC1']);
    expect(generatePlan(planner).leftOut).toEqual([{ reason: { code: 'no_term_found', courseCode: null, term: null, requirementGroupId: null }, courseCode: 'ZZT3', requirementGroupId: null }]);
  });

  it("gives a course as large as the cap a term of its own, and leaves out a course larger than the cap", () => {
    expect(board(input({ creditsPerTerm: 8 }, thesisOf(22)))).toEqual(['2026-2: ZZA1 ZZA2', '2026-3: ZZN1 ZZPE1', '2027-1: ZZAT1 ZZB1', '2027-2: ZZT1', '2027-3: ZZB2 ZZC1']);
    expect(generatePlan(input({ creditsPerTerm: 8 }, thesisOf(23))).leftOut).toEqual([{ reason: { code: 'no_term_found', courseCode: null, term: null, requirementGroupId: null }, courseCode: 'ZZT1', requirementGroupId: null }]);
  });

  it('lists the terms it tried, skipping the summer terms of the standard training type', () => {
    expect(placeCourses(input(), selectCourses(input()).items).window).toEqual([term(2026, 2), term(2026, 3)]);
    const standard = input({}, { trainingType: 'standard' });
    expect(placeCourses(standard, selectCourses(standard).items).window).toEqual([term(2026, 2), term(2027, 1)]);
    expect(board(standard)).toEqual(['2026-2: ZZA1 ZZA2 ZZN1 ZZPE1 ZZAT1 ZZB1', '2027-1: ZZT1 ZZB2 ZZC1']);
    expect(board(input({ creditsPerTerm: 8 }, { ...thesisOf(23), trainingType: 'standard' }))).toEqual([
      '2026-2: ZZA1 ZZA2',
      '2027-1: ZZN1 ZZPE1',
      '2027-2: ZZAT1 ZZB1',
      '2028-1: ZZT1',
      '2028-2: ZZB2 ZZC1',
    ]);
  });

  it(`tries at most ${MAX_BOARD_TERMS} terms`, () => {
    const planner = input({}, { offeringTerms: new Map([['ZZT1', []]]) });
    expect(placeCourses(planner, selectCourses(planner).items).window).toHaveLength(MAX_BOARD_TERMS);
  });

  it(`puts at most ${MAX_TERM_PLACEMENTS} placements in a term`, () => {
    const free = Array.from({ length: MAX_TERM_PLACEMENTS + 1 }, (_, i) => course(`ZZF${i + 10}`, 0));
    const planner = input({}, { groups: [group('free', 'compulsory', 0, free)], combinedMinimums: [], totalCreditsMin: 0 });
    expect(generatePlan(planner).terms.map((t) => t.placements.length)).toEqual([MAX_TERM_PLACEMENTS, 1]);
  });

  it(`plans at most ${MAX_BOARD_TERMS} terms, counting a term in progress`, () => {
    const ONE_COURSE_PER_TERM = 4;
    const many = Array.from({ length: MAX_BOARD_TERMS + 2 }, (_, i) => course(`ZZM${i + 10}`, ONE_COURSE_PER_TERM));
    const planner = input({ creditsPerTerm: ONE_COURSE_PER_TERM }, { groups: [group('many', 'compulsory', null, many)], combinedMinimums: [], totalCreditsMin: 0 }, [ungraded('ZZM10', ONE_COURSE_PER_TERM, 'in_progress', CURRENT_TERM)]);
    expect(generatePlan(planner).terms).toHaveLength(MAX_BOARD_TERMS);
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
    expect(plan.goalNotMet).toEqual([unmet({ code: 'target_not_reachable', term: term(2026, 2), limit: 22, citation: 'QĐ 1175/QĐ-KHTN Điều 7.2', courseCodes: ['ZZT1', 'ZZB2', 'ZZC1'] })]);
    expect(generatePlan(input({ targetGraduationTerm: term(2026, 3) })).goalNotMet).toEqual([]);
  });

  it("names the goal's own load, with no citation, when that load keeps the target out of reach", () => {
    expect(generatePlan(input({ targetGraduationTerm: term(2027, 1), creditsPerTerm: 12 })).goalNotMet).toEqual([
      unmet({ code: 'target_not_reachable', term: term(2027, 1), limit: 12, courseCodes: expect.any(Array), suggestedCreditsPerTerm: 14 }),
    ]);
  });

  it("reports credits per term above the engine's cap, citing it", () => {
    expect(generatePlan(input({ creditsPerTerm: 30 })).goalNotMet).toEqual([unmet({ code: 'credits_per_term_above_cap', term: term(2026, 2), limit: 22, citation: 'QĐ 1175/QĐ-KHTN Điều 7.2' })]);
  });

  it("reports credits per term below the engine's minimum, citing it, and keeps to the goal's load", () => {
    const plan = generatePlan(input({ creditsPerTerm: 5 }));
    expect(plan.goalNotMet).toEqual([unmet({ code: 'credits_per_term_below_minimum', term: term(2026, 2), limit: 9, citation: 'CV 1856/KHTN-ĐT, QĐ 3087/QĐ-KHTN Điều 7.6.a' })]);
    expect(plan.check.terms.every((t) => t.credits <= 10)).toBe(true);
  });

  describe('a credit goal that meets the minimum but leaves a term under it (#738)', () => {
    const fourCreditCourses = (count: number): Partial<CurriculumRules> => ({
      groups: [group('fours', 'compulsory', null, Array.from({ length: count }, (_, i) => course(`ZZF${i + 10}`, 4)))],
      combinedMinimums: [],
      totalCreditsMin: 0,
    });
    const underloaded = unmet({ code: 'credits_per_term_underloads_term', term: term(2026, 2), limit: 9, citation: 'CV 1856/KHTN-ĐT, QĐ 3087/QĐ-KHTN Điều 7.6.a' });

    it.each([10, 11])('reports %i credits per term, which hold only two 4-credit courses, once for the first term, with the engine minimum', (creditsPerTerm) => {
      const plan = generatePlan(input({ creditsPerTerm }, fourCreditCourses(6)));
      expect(plan.check.terms.filter((t) => t.credits > 0).map((t) => t.credits)).toEqual([8, 8, 8]);
      expect(plan.goalNotMet).toEqual([underloaded]);
    });

    it('reports nothing for a goal every planned term reaches the minimum with', () => {
      expect(generatePlan(input({ creditsPerTerm: 12 }, fourCreditCourses(6))).goalNotMet).toEqual([]);
    });

    it('reports nothing for a light last term, which only takes what is left', () => {
      const plan = generatePlan(input({ creditsPerTerm: 12 }, fourCreditCourses(5)));
      expect(plan.check.terms.filter((t) => t.credits > 0).map((t) => t.credits)).toEqual([12, 8]);
      expect(plan.goalNotMet).toEqual([]);
    });

    it('reports nothing without a credit goal, though the last term is light', () => {
      const plan = generatePlan(input({}, fourCreditCourses(6)));
      expect(plan.check.issues.map((i) => i.code)).toContain('load_below_minimum');
      expect(plan.goalNotMet).toEqual([]);
    });

    it('does not blame a goal for a term the plan leaves light without it too, as for a senior with few courses left', () => {
      const seniorYear: Partial<CurriculumRules> = {
        groups: [group('left', 'compulsory', null, [course('ZZF10', 4), course('ZZF11', 4), course('ZZT1', 10)])],
        combinedMinimums: [],
        totalCreditsMin: 0,
        prerequisites: new Map([['ZZT1', ['ZZF10']]]),
      };
      const loads = (plan: ReturnType<typeof generatePlan>) => plan.check.terms.filter((t) => t.credits > 0).map((t) => t.credits);
      const [withGoal, without] = [22, null].map((creditsPerTerm) => generatePlan(input({ creditsPerTerm }, seniorYear)));
      expect([loads(withGoal!), loads(without!)]).toEqual([[8, 10], [8, 10]]);
      expect(withGoal!.check.issues.map((i) => i.code)).toContain('load_below_minimum');
      expect(withGoal!.goalNotMet).toEqual([]);
    });

    it('still blames a goal for its own light term when another term is light without it too', () => {
      const plan = generatePlan(input({ creditsPerTerm: 10 }, { ...fourCreditCourses(6), registrationRules: new Map([['ZZF15', { earliest: { yearOfStudy: 4, number: 2 }, creditMinimum: null, isInternship: false, directlyAfter: null }]]) }));
      expect(plan.goalNotMet).toEqual([underloaded]);
    });

    it('keeps the below-minimum outcome alone for a goal under the minimum', () => {
      expect(generatePlan(input({ creditsPerTerm: 8 }, fourCreditCourses(6))).goalNotMet).toEqual([{ ...underloaded, code: 'credits_per_term_below_minimum' }]);
    });
  });

  it('reports a plan that reaches no graduation within its length, with the courses no term took', () => {
    const plan = generatePlan(input({}, { offeringTerms: new Map([['ZZA1', []]]) }));
    expect(plan.estimatedGraduationTerm).toBeNull();
    expect(plan.goalNotMet).toEqual([unmet({ code: 'graduation_not_reached', limit: 30, citation: 'ADR 0014', courseCodes: ['ZZA1'] })]);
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

    it('reports the internship course in progress by its code', () => {
      expect(leftOutOf(input({ internshipTerm: INTERNSHIP_EARLIEST }, rules, [ungraded('ZZB2', 4, 'in_progress', CURRENT_TERM)]))).toEqual([
        { reason: { code: 'already_in_progress', courseCode: null, term: null, requirementGroupId: null }, courseCode: 'ZZB2', requirementGroupId: null },
      ]);
    });

    it('places the internship course in its term before the other courses, so a light load does not crowd it out', () => {
      expect(placementOf(input({ internshipTerm: INTERNSHIP_EARLIEST, creditsPerTerm: 4 }, rules), 'ZZB2')?.term).toEqual(INTERNSHIP_EARLIEST);
    });

    it('leaves the internship out in the current term and in a curriculum with no training type, naming the goal’s term', () => {
      const notAllowed = (at: typeof CURRENT_TERM) => [
        { reason: { code: 'internship_term_not_allowed', courseCode: null, term: at, requirementGroupId: null }, courseCode: 'ZZB2', requirementGroupId: null },
      ];
      expect(leftOutOf(input({ internshipTerm: CURRENT_TERM }, { registrationRules: zzRegistrationRules() }))).toEqual(notAllowed(CURRENT_TERM));
      expect(leftOutOf(input({ internshipTerm: term(2027, 3) }, { ...rules, trainingType: null }))).toEqual(notAllowed(term(2027, 3)));
    });

    it('names the goal’s term when the internship course counts toward no group', () => {
      expect(leftOutOf(input({ internshipTerm: term(2027, 3) }, { registrationRules: internshipOnly('ZZX9') }))).toEqual([
        { reason: { code: 'internship_not_recorded', courseCode: null, term: term(2027, 3), requirementGroupId: null }, courseCode: null, requirementGroupId: null },
      ]);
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

  it('estimates graduation at the last recorded term, whatever the order of the transcript rows', () => {
    expect(generatePlan(input({}, {}, zzGraduatingTranscript().reverse())).estimatedGraduationTerm).toEqual(term(2025, 1));
  });

  it("accepts credits per term equal to the engine's cap or minimum", () => {
    expect(generatePlan(input({ creditsPerTerm: 22 })).goalNotMet).toEqual([]);
    expect(generatePlan(input({ creditsPerTerm: 9 })).goalNotMet.map((g) => g.code)).toEqual(['credits_per_term_underloads_term']);
  });

  it('reports a target and graduation it cannot reach for a curriculum with no training type, naming only course codes', () => {
    const [target, graduation] = generatePlan(input({ targetGraduationTerm: term(2027, 3) }, { ...thesisShortBy5, trainingType: null })).goalNotMet;
    expect(target).toEqual(unmet({ code: 'target_not_reachable', term: term(2027, 3) }));
    expect(graduation!.courseCodes).toHaveLength(15);
    expect(graduation!.courseCodes.every((code) => code.startsWith('ZZ'))).toBe(true);
  });

  it('names only the courses placed after a missed target, not the slots', () => {
    expect(generatePlan(input({ targetGraduationTerm: term(2026, 2) }, thesisShortBy5)).goalNotMet.map((g) => g.courseCodes)).toEqual([['ZZT1', 'ZZT2', 'ZZT3', 'ZZB2', 'ZZC1']]);
  });

  it('keeps an elective that a term of the plan offers even when no term takes it, rather than swap it', () => {
    const groups = zzCurriculum().groups.map((g) => (g.id === 'tn' ? group('tn', 'elective', 10, [course('ZZT1', 10)]) : g));
    const planner = input({}, { groups, prerequisites: new Map([['ZZT1', ['ZZX9']]]), offeringTerms: new Map([['ZZT1', [1]]]) });
    expect(generatePlan(planner).terms.flatMap((t) => t.placements).filter((p) => p.kind === 'slot')).toEqual([]);
    expect(generatePlan(planner).leftOut).toEqual([{ reason: { code: 'no_term_found', courseCode: null, term: null, requirementGroupId: null }, courseCode: 'ZZT1', requirementGroupId: null }]);
  });

  it('replaces an avoided elective the engine needs when no term of the plan offers it', () => {
    const planner = input({ coursesToAvoid: ['ZZAT1', 'ZZAT2', 'ZZAT3'] }, { offeringTerms: new Map([['ZZAT1', []]]) });
    expect(placedCodes(planner)).toContain('ZZAT2');
    expect(generatePlan(planner).estimatedGraduationTerm).not.toBeNull();
  });

  describe('a main term the plan leaves empty (#739)', () => {
    const thesisInYearTwoTermTwo: Partial<CurriculumRules> = { cohortYear: CURRENT_TERM.year, registrationRules: zzRegistrationRules() };

    it('lists a main term before the last planned term with nothing placed, and leaves it off the terms to save', () => {
      const plan = generatePlan(input({}, thesisInYearTwoTermTwo));
      expect(board(input({}, thesisInYearTwoTermTwo))).toEqual(['2026-2: ZZA1 ZZA2 ZZN1 ZZPE1 ZZAT1 ZZB1', '2026-3: ZZB2 ZZC1', '2027-2: ZZT1']);
      expect(plan.emptyTerms).toEqual([term(2027, 1)]);
    });

    it("has the engine check the empty term's load, so its 0 credits and the minimum it misses come with the engine's citation", () => {
      const { check } = generatePlan(input({}, thesisInYearTwoTermTwo));
      expect(check.terms).toContainEqual(expect.objectContaining({ term: term(2027, 1), credits: 0, kind: 'main' }));
      expect(check.issues.filter((i) => i.term?.year === 2027 && i.term.number === 1)).toEqual([
        expect.objectContaining({ code: 'load_below_minimum', kind: 'flag', credits: 0, limit: 10, citation: expect.stringContaining('Điều') }),
      ]);
    });

    it('leaves out a summer term of the standard training type and the terms after the last planned term', () => {
      expect(generatePlan(input({}, { ...thesisInYearTwoTermTwo, trainingType: 'standard' })).emptyTerms).toEqual([]);
      expect(generatePlan(input()).emptyTerms).toEqual([]);
      const neverOffered = input({}, { offeringTerms: new Map([['ZZT1', []]]) });
      expect(placeCourses(neverOffered, selectCourses(neverOffered).items).window).toHaveLength(MAX_BOARD_TERMS);
      expect(generatePlan(neverOffered).emptyTerms).toEqual([]);
    });
  });
});
