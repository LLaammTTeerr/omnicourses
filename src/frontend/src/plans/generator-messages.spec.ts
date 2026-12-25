import { describe, expect, it } from 'vitest';
import { GOAL_NOT_MET_CODES, LEFT_OUT_REASON_CODES, PLACEMENT_REASON_CODES, type BlockingRule } from './api.js';
import { GENERATOR_MESSAGES } from './generator-messages.js';

describe.each(['vi', 'en'] as const)('generator messages in %s', (lang) => {
  const { placementReason, leftOut, goalNotMet, blockingRule, internshipAfterTarget } = GENERATOR_MESSAGES[lang];
  const group = 'ZZ Group';
  const course = 'ZZ101';
  const term = '2027–2028';
  const reason = { group, course, term, credits: 6 };
  const goal = { requested: 29, limit: 25, load: 21, term, graduation: '2028–2029', suggested: null, capped: false };

  it('words every placement reason with its relevant parameters', () => {
    expect(Object.keys(placementReason).sort()).toEqual([...PLACEMENT_REASON_CODES].sort());
    expect(placementReason.in_progress(reason)).toBeTruthy();
    for (const code of ['compulsory', 'chosen_elective', 'group_elective', 'avoided_but_needed', 'group_slot'] as const) {
      expect(placementReason[code](reason)).toContain(group);
    }
    expect(placementReason.group_slot(reason)).toContain('6');
    expect(placementReason.prerequisite(reason)).toContain(course);
    expect(placementReason.internship(reason)).toContain(term);
  });

  it('words every exclusion, including a slot with no course code', () => {
    expect(Object.keys(leftOut).sort()).toEqual([...LEFT_OUT_REASON_CODES].sort());
    expect(leftOut.in_progress_in_earlier_term(reason)).toContain(term);
    for (const code of ['in_progress_in_earlier_term', 'not_in_curriculum', 'already_passed', 'already_in_progress', 'no_term_found'] as const) {
      expect(leftOut[code](reason)).toContain(course);
    }
    expect(leftOut.no_term_found({ ...reason, course: null })).toContain(group);
  });

  it('explains why the internship was left out of the chosen term', () => {
    expect(leftOut.internship_before_earliest_term(reason)).toBe(lang === 'vi'
      ? `Bạn có thể học môn thực tập ${course} sớm nhất vào ${term}.`
      : `The earliest you can take the internship course ${course} is ${term}.`);
    expect(leftOut.internship_term_not_allowed(reason)).toBe(lang === 'vi'
      ? `Không thể xếp ${course} vào ${term}. Hãy chọn một học kỳ sắp tới có trong lộ trình và có mở môn này.`
      : `${course} can’t be scheduled for ${term}. Choose a future term in your plan when this course is offered.`);
    expect(leftOut.internship_not_recorded(reason)).toBe(lang === 'vi'
      ? `OmniCourse chưa có thông tin về môn thực tập của chương trình bạn học, nên chưa thể xếp môn này vào ${term}.`
      : `OmniCourse is missing the internship course details for your program, so it couldn’t schedule an internship for ${term}.`);
  });

  it('uses the goal and the load limit', () => {
    expect(Object.keys(goalNotMet).sort()).toEqual([...GOAL_NOT_MET_CODES].sort());
    for (const code of ['credits_per_term_above_cap', 'credits_per_term_below_minimum'] as const) {
      for (const part of [term, '29', '25']) expect(goalNotMet[code](goal)).toContain(part);
    }
    for (const part of [term, '29', '25', '21']) expect(goalNotMet.credits_per_term_underloads_term(goal)).toContain(part);
    expect(goalNotMet.graduation_not_reached(goal)).toContain('25');
  });

  it('claims nothing about the load a plan keeps under the minimum, as one course can be larger than the goal', () => {
    expect(goalNotMet.credits_per_term_below_minimum({ ...goal, requested: 5, limit: 9 })).toBe(lang === 'vi'
      ? `Mục tiêu 5 tín chỉ thấp hơn mức tối thiểu 9 tín chỉ của ${term}.`
      : `Your goal of 5 credits is below the 9-credit minimum for ${term}.`);
  });

  it('says what the plan does with its credits per term and which load reaches the target', () => {
    const { target_not_reachable: missed } = goalNotMet;
    expect(missed({ ...goal, limit: 14, suggested: 18 })).toBe(lang === 'vi'
      ? 'Với 14 tín chỉ mỗi học kỳ, lộ trình này kết thúc vào 2028–2029. Với 18 tín chỉ, lộ trình đạt mục tiêu của bạn.'
      : 'At 14 credits per term this plan ends in 2028–2029. With 18 it reaches your target.');
    expect(missed({ ...goal, limit: 1, suggested: 18, graduation: null })).toBe(lang === 'vi'
      ? 'Với 1 tín chỉ mỗi học kỳ, lộ trình này chưa đủ điều kiện tốt nghiệp. Với 18 tín chỉ, lộ trình đạt mục tiêu của bạn.'
      : 'At 1 credit per term this plan does not reach graduation. With 18 it reaches your target.');
  });

  it('blames the credit cap only when it is the reason, and otherwise says only that this plan is late', () => {
    const { target_not_reachable: missed } = goalNotMet;
    expect(missed({ ...goal, capped: true })).toBe(lang === 'vi'
      ? 'Ngay cả với mức tín chỉ tối đa mỗi học kỳ, lộ trình này vẫn không kịp mục tiêu của bạn.'
      : 'Even at the credit cap, this plan misses your target.');
    expect(missed(goal)).toBe(lang === 'vi' ? `Theo lộ trình này, bạn không kịp tốt nghiệp vào ${term}.` : `This plan does not reach graduation by ${term}.`);
  });

  it('states the rule that holds a course back, with the course, the target or the credits it asks for', () => {
    const rule: Omit<BlockingRule, 'code'> = { courseCode: 'ZZ204', missingCourseCodes: ['ZZ102', 'ZZ103'], offeredTermNumbers: [], limit: 140, requiredTerm: { year: 2026, number: 1 }, afterCourseCode: 'ZZ203', citation: 'ZZ' };
    const worded = Object.fromEntries((Object.keys(blockingRule) as BlockingRule['code'][]).map((code) => [code, blockingRule[code]!({ ...rule, code }, term)]));
    expect(worded).toEqual(lang === 'vi'
      ? {
          prerequisite_not_met: `ZZ204 cần học xong ZZ102, ZZ103 trước ${term}.`,
          not_directly_after: 'Bạn chỉ có thể học ZZ204 ngay sau học kỳ học ZZ203.',
          registration_credits_below_minimum: 'Bạn cần tích lũy 140 tín chỉ trước khi đăng ký ZZ204.',
        }
      : {
          prerequisite_not_met: `ZZ204 needs ZZ102, ZZ103 passed before ${term}.`,
          not_directly_after: 'ZZ204 can only be taken in the term right after ZZ203.',
          registration_credits_below_minimum: 'You need to have earned 140 credits before you register for ZZ204.',
        });
    expect(internshipAfterTarget(term)).toBe(lang === 'vi' ? `Học kỳ thực tập bạn chọn, ${term}, muộn hơn mục tiêu của bạn.` : `The internship term you chose, ${term}, is after your target.`);
  });
});

it('counts one credit in the singular in English', () => {
  const { goalNotMet, placementReason, planWith } = GENERATOR_MESSAGES.en;
  const goal = { requested: 1, limit: 9, load: 1, term: 'Term 2', graduation: null, suggested: null, capped: false };
  expect(goalNotMet.credits_per_term_below_minimum(goal)).toBe('Your goal of 1 credit is below the 9-credit minimum for Term 2.');
  expect(goalNotMet.credits_per_term_underloads_term(goal)).toBe('With your goal of 1 credit, Term 2 holds only 1 credit, below the 9-credit minimum.');
  expect(placementReason.group_slot({ group: 'ZZ Group', course: null, term: null, credits: 1 })).toContain('1 credit reserved for');
  expect(planWith(1)).toBe('Plan with 1 credit');
});
