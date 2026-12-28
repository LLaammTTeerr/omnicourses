import { describe, expect, it } from 'vitest';
import { byText } from '../common/collections.js';
import type { CurriculumRules } from '../curriculum/curriculum-rules.js';
import { apcs2024 } from '../curriculum/seeds/apcs-2024.js';
import { apcs2025 } from '../curriculum/seeds/apcs-2025.js';
import type { CurriculumSeed } from '../curriculum/seeds/seed-types.js';
import { creditCaps, mainTermMaximum } from '../rules/credit-caps.js';
import { checkPlan } from '../rules/plan-issues.js';
import { course, graded, group, term, ungraded, zzCurriculum, zzRegistrationRules } from '../rules/testing/fixtures.js';
import { type BoardTerm, CITATIONS, type Placement } from '../rules/types.js';
import { compareTerms, nextTerm, previousTerm, type Term } from '../terms/term.js';
import type { TranscriptEntry } from '../transcript/transcript-entry.js';
import type { GeneratedPlanDto, GoalNotMetDto } from './plan-generator.dto.js';
import { generatePlan, type PlannerInput, type PlanningGoal } from './plan-generator.js';

const CURRENT_TERM = term(2026, 1);
const LAST_YEAR = term(2025, 3);
const CAP = mainTermMaximum('advanced');
const GRADUATION_COURSES = ['CS468', 'CS469', 'CS470'];
const NO_GOAL: PlanningGoal = { targetGraduationTerm: null, creditsPerTerm: null, internshipTerm: null, coursesToTake: [], coursesToAvoid: [] };

function rulesOf({ program, curriculum, groups, blocks, no_prerequisites, registration_rules = [] }: CurriculumSeed): CurriculumRules {
  const exceptions = new Map(no_prerequisites?.except.map((e) => [e.code, e.requires]));
  return {
    programCode: program.code,
    trainingType: program.training_type,
    cohortYear: curriculum.cohort_year,
    curriculumCode: curriculum.code,
    totalCreditsMin: curriculum.total_credits_min,
    groups: groups
      .map((g) => ({
        id: g.name,
        name: g.name,
        nameEn: null,
        kind: g.kind,
        creditsTotal: g.credits_total,
        creditsTotalMin: g.credits_total_min,
        overflowToGroupId: g.overflow_to ?? null,
        options: g.options_are_rules ? g.options!.map((o) => o.codes) : [],
        courses: g.rows
          .map((r) => course(r.code, r.credits, { countsTowardTotal: r.counts_toward_total, countsTowardGpa: r.counts_toward_gpa }))
          .sort((a, b) => byText(a.code, b.code)),
      }))
      .sort((a, b) => byText(a.name, b.name)),
    combinedMinimums: blocks.filter((b) => b.at_least).map((b) => ({ id: b.name, name: b.name, creditsMin: b.credits, officialNotes: null, groupIds: b.groups })),
    prerequisites: new Map(groups.flatMap((g) => g.rows.map(({ code }) => [code, exceptions.get(code) ?? []]))),
    offeringTerms: new Map(),
    registrationRules: new Map(
      registration_rules.map((r) => [
        r.code,
        {
          earliest: r.earliest ? { yearOfStudy: r.earliest.year_of_study, number: r.earliest.term_number } : null,
          creditMinimum: r.accumulated_credits_min ? { credits: r.accumulated_credits_min.credits, from: term(r.accumulated_credits_min.from.year, r.accumulated_credits_min.from.term_number) } : null,
          isInternship: r.is_internship ?? false,
          directlyAfter: r.directly_after ?? null,
        },
      ]),
    ),
  };
}

const [rules2024, rules2025] = [rulesOf(apcs2024), rulesOf(apcs2025)];

const plannerFor = (rules: CurriculumRules, goal: Partial<PlanningGoal>, transcript: TranscriptEntry[] = [], currentTerm: Term = CURRENT_TERM): PlannerInput => ({ rules, transcript, currentTerm, goal: { ...NO_GOAL, ...goal } });
const coursesOf = (rules: CurriculumRules) => rules.groups.flatMap((g) => g.courses);
const passed = (rules: CurriculumRules, codes: (code: string) => boolean) => coursesOf(rules).filter(({ code }) => codes(code)).map(({ code, credits }) => graded(code, credits, 8, LAST_YEAR));
const missedTarget = (planner: PlannerInput) => generatePlan(planner).goalNotMet.find(({ code }) => code === 'target_not_reachable');
const withLoad = (planner: PlannerInput, creditsPerTerm: number | null): PlannerInput => ({ ...planner, goal: { ...planner.goal, creditsPerTerm } });
const unmetWithLoad = (planner: PlannerInput, creditsPerTerm: number) => generatePlan(withLoad(planner, creditsPerTerm)).goalNotMet.map(({ code }) => code);
const coursesNamed = (planner: PlannerInput) => [...new Set(missedTarget(planner)?.blockingRules.map((rule) => rule.courseCode))];
const NO_CAUSE = { citation: null, suggestedCreditsPerTerm: null, blockingRules: [], internshipTerm: null };
const blockingRule = (fields: Partial<GoalNotMetDto['blockingRules'][number]>) => ({ missingCourseCodes: [], offeredTermNumbers: [], limit: null, requiredTerm: null, afterCourseCode: null, ...fields });

describe.each([
  { cohort: 2024, rules: rules2024 },
  { cohort: 2025, rules: rules2025 },
])('what keeps an APCS $cohort student from the target graduation term (UC-07 A5)', ({ cohort, rules }) => {
  const thesisFrom = term(cohort + 3, 2);
  const onlyTheThesisLeft = passed(rules, (code) => !GRADUATION_COURSES.includes(code));

  it.each([null, 5, CAP])('is the earliest term of the thesis when only the thesis is left, whatever the credits per term (%s)', (creditsPerTerm) => {
    const target = previousTerm(thesisFrom);
    expect(missedTarget(plannerFor(rules, { targetGraduationTerm: target, creditsPerTerm }, onlyTheThesisLeft))).toEqual({
      ...NO_CAUSE,
      code: 'target_not_reachable',
      term: target,
      limit: creditsPerTerm ?? CAP,
      courseCodes: ['CS468'],
      blockingRules: [blockingRule({ code: 'before_earliest_term', courseCode: 'CS468', requiredTerm: thesisFrom, citation: CITATIONS.curriculumTermsEarliestTerm })],
    });
  });

  it('is the credits a student needs before registering for the thesis, named after its earliest term when both rules hold it back', () => {
    const halfway = passed(rules, (code) => code.startsWith('CS1') || code.startsWith('CS2') || code.startsWith('MTH'));
    const target = previousTerm(thesisFrom);
    const planner = plannerFor(rules, { targetGraduationTerm: target }, halfway, previousTerm(target));
    expect(missedTarget(planner)?.blockingRules.map((r) => [r.courseCode, r.code, r.limit])).toEqual([
      ['CS468', 'before_earliest_term', null],
      ['CS468', 'registration_credits_below_minimum', 140],
    ]);
    const aTermLater = { ...planner, currentTerm: target, goal: { ...planner.goal, targetGraduationTerm: thesisFrom } };
    expect(missedTarget(aTermLater)).toMatchObject({ ...NO_CAUSE, blockingRules: [{ courseCode: 'CS468', code: 'registration_credits_below_minimum', limit: 140, citation: CITATIONS.graduationProjectCredits }] });
  });

  it('is the course the capstone follows when the plan takes the capstone, never the thesis it does not take', () => {
    const target = thesisFrom;
    expect(missedTarget(plannerFor(rules, { targetGraduationTerm: target, coursesToAvoid: ['CS468'] }, onlyTheThesisLeft))?.blockingRules).toEqual([
      blockingRule({ code: 'prerequisite_not_met', courseCode: 'CS470', missingCourseCodes: ['CS469'], citation: CITATIONS.prerequisite }),
      blockingRule({ code: 'not_directly_after', courseCode: 'CS470', afterCourseCode: 'CS469', requiredTerm: nextTerm(target), citation: CITATIONS.curriculumTermsRightAfter }),
    ]);
  });

  it('is only the capstone course that is blocked, not the one that waits for it', () => {
    const target = previousTerm(thesisFrom);
    expect(missedTarget(plannerFor(rules, { targetGraduationTerm: target, coursesToAvoid: ['CS468'] }, onlyTheThesisLeft))?.blockingRules).toEqual([
      blockingRule({ code: 'before_earliest_term', courseCode: 'CS469', requiredTerm: thesisFrom, citation: CITATIONS.curriculumTermsEarliestTerm }),
    ]);
  });

  it("is the student's own load when a higher one reaches the target, and the lowest such load is offered", () => {
    const planner = plannerFor(rules, { targetGraduationTerm: term(2029, 3), creditsPerTerm: 14 });
    expect(missedTarget(planner)).toMatchObject({ ...NO_CAUSE, limit: 14, suggestedCreditsPerTerm: 18 });
    expect([15, 16, 17, 18].map((load) => missedTarget(withLoad(planner, load)) === undefined)).toEqual([false, false, false, true]);
  });

  it('is offered a load that also keeps its terms at the minimum, past a lower one whose plan would report a light term in its turn', () => {
    const planner = plannerFor(rules, { targetGraduationTerm: term(2030, 1), creditsPerTerm: 14 });
    expect(unmetWithLoad(planner, 16)).toEqual(['credits_per_term_underloads_term']);
    expect(missedTarget(planner)).toMatchObject({ ...NO_CAUSE, suggestedCreditsPerTerm: 17 });
    expect(unmetWithLoad(planner, 17)).toEqual([]);
  });

  it.each([null, 14, CAP, 30])('is the credit cap when no load within it reaches the target and a plan without it does (%s credits per term)', (creditsPerTerm) => {
    const target = term(2029, 1);
    expect(missedTarget(plannerFor(rules, { targetGraduationTerm: target, creditsPerTerm }))).toMatchObject({ ...NO_CAUSE, term: target, limit: creditsPerTerm === 14 ? 14 : CAP, citation: CITATIONS.creditCaps });
  });

  it('is the credit cap, not a rule of the thesis, when a plan without the cap finishes the credits the thesis needs in time', () => {
    const askedThreeTermsBefore = previousTerm(previousTerm(previousTerm(thesisFrom)));
    expect(missedTarget(plannerFor(rules, { targetGraduationTerm: thesisFrom }, [], askedThreeTermsBefore))).toMatchObject({ ...NO_CAUSE, citation: CITATIONS.creditCaps });
  });

  describe('when the internship course cannot be taken by the target', () => {
    const target = previousTerm(term(cohort + 2, 3));
    const chosen = { coursesToTake: ['CS404'] };

    it.each([
      { from: 'the current term', targetGraduationTerm: CURRENT_TERM },
      { from: 'the last term before it', targetGraduationTerm: target },
    ])('is not that course, which the planner picked and can swap, for a target in $from', ({ targetGraduationTerm }) => {
      expect(coursesNamed(plannerFor(rules, { targetGraduationTerm }))).toEqual(['CS468']);
      expect(coursesNamed(plannerFor(rules, { targetGraduationTerm, coursesToAvoid: ['CS468'] }))).not.toContain('CS404');
      expect(coursesNamed(plannerFor(rules, { targetGraduationTerm, ...chosen }))).toEqual(['CS468', 'CS404']);
    });

    it('is the credit cap when that course alone is late without the cap, and nothing when swapping it is enough', () => {
      const thesisPassed = passed(rules, (code) => code === 'CS468');
      expect(missedTarget(plannerFor(rules, { targetGraduationTerm: target }, thesisPassed))).toMatchObject({ ...NO_CAUSE, citation: CITATIONS.creditCaps });
      const fewElectivesLeft = passed(rules, (code) => !/^CS4/.test(code) || code === 'CS468');
      const planner = plannerFor(rules, { targetGraduationTerm: target }, fewElectivesLeft, previousTerm(previousTerm(target)));
      expect(missedTarget(planner)).toMatchObject({ ...NO_CAUSE, courseCodes: ['CS404'] });
      expect(missedTarget({ ...planner, goal: { ...planner.goal, coursesToAvoid: ['CS404'] } })).toBeUndefined();
    });
  });

  it('is the internship term the student chose when it is after the target, and no load is offered', () => {
    const internshipTerm = term(2031, 3);
    expect(missedTarget(plannerFor(rules, { targetGraduationTerm: term(2029, 3), creditsPerTerm: 14, internshipTerm }))).toMatchObject({ ...NO_CAUSE, internshipTerm });
  });

  it('is nothing when the plan meets the target', () => {
    expect(generatePlan(plannerFor(rules, { targetGraduationTerm: thesisFrom }, onlyTheThesisLeft)).goalNotMet).toEqual([]);
    expect(generatePlan(plannerFor(rules, { targetGraduationTerm: term(2029, 3), creditsPerTerm: 18 })).goalNotMet.map((g) => g.code)).not.toContain('target_not_reachable');
  });
});

describe('what keeps a plan from the target graduation term (UC-07 A5)', () => {
  const only = (credits: number[], rules: Partial<CurriculumRules> = {}): CurriculumRules =>
    zzCurriculum({ groups: [group('left', 'compulsory', null, credits.map((c, i) => course(`ZZF${i + 1}`, c)))], combinedMinimums: [], totalCreditsMin: 0, ...rules });
  const ONE_AFTER_ANOTHER = new Map([['ZZF2', ['ZZF1']], ['ZZF3', ['ZZF2']], ['ZZF4', ['ZZF3']], ['ZZF5', ['ZZF4']]]);
  const FIVE_COURSES = [4, 4, 4, 4, 4];

  it('is the first course of a long prerequisite chain that no term up to the target can take, not the ones after it', () => {
    const chain = only(FIVE_COURSES, { prerequisites: ONE_AFTER_ANOTHER });
    expect(missedTarget(plannerFor(chain, { targetGraduationTerm: term(2026, 3) }))).toMatchObject({
      ...NO_CAUSE,
      courseCodes: ['ZZF3', 'ZZF4', 'ZZF5'],
      blockingRules: [blockingRule({ code: 'prerequisite_not_met', courseCode: 'ZZF3', missingCourseCodes: ['ZZF2'], citation: CITATIONS.prerequisite })],
    });
  });

  it('is the term numbers a course is taught in, not the courses that wait for it', () => {
    const taughtOnceAYear = only(FIVE_COURSES, { prerequisites: ONE_AFTER_ANOTHER, offeringTerms: new Map([['ZZF1', [1]]]) });
    expect(missedTarget(plannerFor(taughtOnceAYear, { targetGraduationTerm: term(2026, 3) }))?.blockingRules).toEqual([
      blockingRule({ code: 'not_offered', courseCode: 'ZZF1', offeredTermNumbers: [1], citation: CITATIONS.offering }),
    ]);
  });

  it('is the rule of a course that no term can take at all', () => {
    const neverTaught = only(FIVE_COURSES, { offeringTerms: new Map([['ZZF5', []]]) });
    expect(missedTarget(plannerFor(neverTaught, { targetGraduationTerm: term(2026, 3) }))?.blockingRules).toEqual([blockingRule({ code: 'not_offered', courseCode: 'ZZF5', citation: CITATIONS.offering })]);
  });

  it('is at most three rules, those of the courses the plan places last first', () => {
    const FROM_YEAR_TERM = { ZZF1: term(2027, 1), ZZF2: term(2027, 3), ZZF3: term(2027, 2), ZZF4: term(2028, 1), ZZF5: term(2026, 2) };
    const registrationRules = new Map(
      Object.entries(FROM_YEAR_TERM).map(([code, { year, number }]) => [code, { earliest: { yearOfStudy: year - 2023, number }, creditMinimum: null, isInternship: false, directlyAfter: null }]),
    );
    const planner = plannerFor(only(FIVE_COURSES, { registrationRules }), { targetGraduationTerm: term(2026, 3) });
    expect(missedTarget(planner)?.blockingRules.map((r) => [r.courseCode, r.requiredTerm])).toEqual([
      ['ZZF4', term(2028, 1)],
      ['ZZF2', term(2027, 3)],
      ['ZZF3', term(2027, 2)],
    ]);
  });

  it('offers a lower load than the cap when the cap itself ends later, as the planner fills terms in order', () => {
    const planner = plannerFor(only([10, 10, 3, 2], { prerequisites: new Map([['ZZF4', ['ZZF3']]]) }), { targetGraduationTerm: term(2026, 3), creditsPerTerm: 12 });
    expect(missedTarget(withLoad(planner, CAP))).toBeDefined();
    expect(missedTarget(planner)).toMatchObject({ ...NO_CAUSE, suggestedCreditsPerTerm: 13 });
    expect(missedTarget(withLoad(planner, 13))).toBeUndefined();
  });

  it('never offers a load under the minimum, which the plan would report in its turn', () => {
    const planner = plannerFor(only([4, 4]), { targetGraduationTerm: term(2026, 2), creditsPerTerm: 5 });
    const { min } = creditCaps({ trainingType: 'advanced', cohortYear: planner.rules.cohortYear }, term(2026, 2));
    expect(missedTarget(withLoad(planner, 8))).toBeUndefined();
    expect(missedTarget(planner)).toMatchObject({ ...NO_CAUSE, suggestedCreditsPerTerm: min });
    expect(generatePlan(withLoad(planner, min)).goalNotMet).toEqual([]);
  });

  it('offers a load that leaves a term light when every load that reaches the target does', () => {
    const planner = plannerFor(only([10, 8, 2, 14, 5], { offeringTerms: new Map([['ZZF5', [2]]]) }), { targetGraduationTerm: term(2027, 1), creditsPerTerm: 14 });
    expect([16, 18, CAP].map((load) => missedTarget(withLoad(planner, load)) === undefined)).toEqual([false, false, false]);
    expect(unmetWithLoad(planner, 17)).toEqual(['credits_per_term_underloads_term']);
    expect(missedTarget(planner)).toMatchObject({ ...NO_CAUSE, suggestedCreditsPerTerm: 17 });
  });

  it.each([
    { electives: ['ZZE1', 'ZZE2'], named: ['ZZE2', 'ZZE1'] },
    { electives: ['ZZE1', 'ZZE2', 'ZZE3'], named: ['ZZE1'] },
    { electives: ['ZZE1', 'ZZE2', 'ZZE3', 'ZZE4'], named: [] },
  ])('is the rule of $named when two of $electives are needed and the first two are taught too late', ({ electives, named }) => {
    const twoNeeded = only([], { groups: [group('two', 'elective', 8, electives.map((code) => course(code, 4)))], offeringTerms: new Map([['ZZE1', [1]], ['ZZE2', [1]]]) });
    expect(coursesNamed(plannerFor(twoNeeded, { targetGraduationTerm: term(2026, 3) }))).toEqual(named);
  });

  it('is the rule of a third course in the place of an elective that another course can replace', () => {
    const { groups } = only([4, 4, 4]);
    const rules = only([], {
      groups: [...groups, group('one', 'elective', 4, [course('ZZE1', 4), course('ZZE2', 4)])],
      offeringTerms: new Map([['ZZF1', [1]], ['ZZF2', [1]], ['ZZF3', [1]], ['ZZE1', [1]]]),
    });
    expect(coursesNamed(plannerFor(rules, { targetGraduationTerm: term(2026, 3) }))).toEqual(['ZZF3', 'ZZF2', 'ZZF1']);
  });

  it('is not the prerequisite of an elective that another course can replace', () => {
    const groups = (others: string[]) => [group('one', 'elective', 4, [course('ZZE1', 4)]), group('more', 'elective', 0, others.map((code) => course(code, 4)), 'one')];
    const rules: Partial<CurriculumRules> = { prerequisites: new Map([['ZZE1', ['ZZP1']]]), offeringTerms: new Map([['ZZP1', [1]]]) };
    const target = { targetGraduationTerm: term(2026, 3) };
    expect(coursesNamed(plannerFor(only([], { ...rules, groups: groups(['ZZP1']) }), target))).toEqual(['ZZP1']);
    expect(coursesNamed(plannerFor(only([], { ...rules, groups: groups(['ZZE2', 'ZZP1']) }), target))).toEqual([]);
  });

  it('is the credit cap when one course alone is larger than it', () => {
    expect(missedTarget(plannerFor(only([CAP + 1]), { targetGraduationTerm: term(2027, 3) }))).toMatchObject({ ...NO_CAUSE, citation: CITATIONS.creditCaps });
  });

  it('is left unsaid when no rule, load or cap is behind it, as for a target in the current term', () => {
    const planner = plannerFor(only([4]), { targetGraduationTerm: CURRENT_TERM });
    expect(generatePlan(planner).goalNotMet).toEqual([{ ...NO_CAUSE, code: 'target_not_reachable', term: CURRENT_TERM, limit: CAP, courseCodes: ['ZZF1'] }]);
  });
});

describe('the cause a plan names for a missed target, over random transcripts and goals', () => {
  const PLANS_PER_CURRICULUM = 100;
  const YEARS_TO_TARGET = 4;
  const HIGHEST_LOAD_ASKED = 24;

  function randomFrom(seed: number): () => number {
    let state = seed;
    return () => {
      state = (Math.imul(state, 1_664_525) + 1_013_904_223) >>> 0;
      return state / 2 ** 32;
    };
  }

  function randomPlanner(rules: CurriculumRules, random: () => number): PlannerInput {
    const upTo = (count: number) => Math.floor(random() * count);
    const later = (from: Term, terms: number): Term => (terms === 0 ? from : later(nextTerm(from), terms - 1));
    const share = random();
    const currentTerm = later(CURRENT_TERM, upTo(4));
    const transcript = coursesOf(rules)
      .filter(() => random() < share)
      .map(({ code, credits }) => (random() < 0.1 ? ungraded(code, credits, 'in_progress', currentTerm) : graded(code, credits, random() < 0.1 ? 3 : 8, LAST_YEAR)));
    const goal = {
      targetGraduationTerm: later(currentTerm, upTo(YEARS_TO_TARGET * 3)),
      creditsPerTerm: random() < 0.3 ? null : 1 + upTo(HIGHEST_LOAD_ASKED),
      internshipTerm: random() < 0.2 ? later(currentTerm, 1 + upTo(YEARS_TO_TARGET * 3)) : null,
    };
    return plannerFor(rules, goal, transcript, currentTerm);
  }

  function issuesWhenMovedToTheTarget({ rules, transcript, currentTerm, goal }: PlannerInput, { terms }: GeneratedPlanDto, courseCode: string | null) {
    const target = goal.targetGraduationTerm!;
    const inTarget = ({ term }: { term: Term | null }) => term !== null && compareTerms(term, target) === 0;
    const others: BoardTerm[] = terms.map((t) => ({ term: t.term, placements: t.placements.filter((p) => p.courseCode !== courseCode) }));
    const moved: Placement[] = [...(others.find(inTarget)?.placements ?? []), { kind: 'course', courseCode, requirementGroupId: null, credits: null }];
    const board = [...others.filter((t) => !inTarget(t)), { term: target, placements: moved }];
    return checkPlan({ planId: '', rules, transcript, terms: board, catalogCredits: new Map(), currentTerm }).issues.filter((i) => i.courseCode === courseCode && inTarget(i));
  }

  const withAPrerequisiteChain = zzCurriculum({
    prerequisites: new Map([['ZZA2', ['ZZA1']], ['ZZB1', ['ZZA2']], ['ZZC1', ['ZZB1']], ['ZZT1', ['ZZC1']]]),
    offeringTerms: new Map([['ZZA1', [1, 3]], ['ZZC1', [2]]]),
    registrationRules: zzRegistrationRules(),
  });

  const APCS_CAUSES = ['target met', 'load', 'cap', 'internship', 'before_earliest_term', 'registration_credits_below_minimum'];

  it.each([
    { curriculum: 'APCS 2024', rules: rules2024, causes: APCS_CAUSES },
    { curriculum: 'APCS 2025', rules: rules2025, causes: APCS_CAUSES },
    { curriculum: 'a curriculum with a prerequisite chain and offering terms', rules: withAPrerequisiteChain, causes: ['target met', 'load', 'internship', 'prerequisite_not_met', 'not_offered', 'not_directly_after'] },
  ])('offers the lowest load that meets the target with no light term, and names only a rule the engine reports there for a course the plan needs, for $curriculum', ({ rules, causes }) => {
    const random = randomFrom(rules.cohortYear);
    const { min } = creditCaps({ trainingType: 'advanced', cohortYear: rules.cohortYear }, CURRENT_TERM);
    const seen = new Set<string>();
    for (let n = 0; n < PLANS_PER_CURRICULUM; n++) {
      const planner = randomPlanner(rules, random);
      const target = planner.goal.targetGraduationTerm!;
      const plan = generatePlan(planner);
      const missed = plan.goalNotMet.find(({ code }) => code === 'target_not_reachable');
      expect(missed === undefined).toBe(plan.estimatedGraduationTerm !== null && compareTerms(plan.estimatedGraduationTerm, target) <= 0);
      if (!missed) {
        seen.add('target met');
        continue;
      }
      const { suggestedCreditsPerTerm: load, citation, blockingRules, internshipTerm } = missed;
      expect([load !== null, citation !== null, blockingRules.length > 0 || internshipTerm !== null].filter(Boolean).length).toBeLessThanOrEqual(1);
      if (load !== null) {
        seen.add('load');
        const lowestOffered = Math.max(planner.goal.creditsPerTerm! + 1, min!);
        expect(load).toBeGreaterThanOrEqual(lowestOffered);
        expect(unmetWithLoad(planner, load)).toEqual([]);
        if (load > lowestOffered) expect(unmetWithLoad(planner, load - 1)).not.toEqual([]);
      }
      if (citation !== null) {
        seen.add('cap');
        expect(plan.check.terms.find((t) => compareTerms(t.term, target) === 0)?.caps?.max).toBe(CAP);
      }
      if (internshipTerm !== null) seen.add('internship');
      for (const { code, courseCode, citation: source, limit, afterCourseCode } of blockingRules) {
        seen.add(code);
        expect(issuesWhenMovedToTheTarget(planner, plan, courseCode)).toContainEqual(expect.objectContaining({ code, kind: 'violation', citation: source, limit, afterCourseCode }));
        const avoidingIt = { ...planner, goal: { ...planner.goal, coursesToAvoid: [courseCode!] } };
        expect(missedTarget(avoidingIt)?.blockingRules ?? []).not.toEqual(blockingRules.filter((rule) => rule.courseCode !== courseCode));
      }
    }
    expect([...seen]).toEqual(expect.arrayContaining(causes));
  });
});
