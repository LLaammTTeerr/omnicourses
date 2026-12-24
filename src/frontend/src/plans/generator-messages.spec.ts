import { describe, expect, it } from 'vitest';
import { GOAL_NOT_MET_CODES, LEFT_OUT_REASON_CODES, PLACEMENT_REASON_CODES } from './api.js';
import { GENERATOR_MESSAGES } from './generator-messages.js';

describe.each(['vi', 'en'] as const)('generator messages in %s', (lang) => {
  const { placementReason, leftOut, goalNotMet } = GENERATOR_MESSAGES[lang];
  const group = 'ZZ Group';
  const course = 'ZZ101';
  const term = '2027–2028';
  const reason = { group, course, term, credits: 6 };
  const goal = { requested: 29, limit: 25, load: 21, term, courses: ['ZZ204'] };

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

  it('uses the goal, the load limit and the late courses, with readable wording for a missing limit', () => {
    expect(Object.keys(goalNotMet).sort()).toEqual([...GOAL_NOT_MET_CODES].sort());
    for (const code of ['credits_per_term_above_cap', 'credits_per_term_below_minimum'] as const) {
      for (const part of [term, '29', '25']) expect(goalNotMet[code](goal)).toContain(part);
    }
    for (const part of [term, '29', '25', '21']) expect(goalNotMet.credits_per_term_underloads_term(goal)).toContain(part);
    for (const part of [term, '25', 'ZZ204']) expect(goalNotMet.target_not_reachable(goal)).toContain(part);
    for (const part of ['25', 'ZZ204']) expect(goalNotMet.graduation_not_reached(goal)).toContain(part);
    expect(goalNotMet.target_not_reachable({ ...goal, limit: null, courses: [] })).not.toMatch(/null|undefined|ZZ204/);
  });
});
