import { describe, expect, it } from 'vitest';
import { event, HOLIDAY, TERM_END, TERM_START } from '../calendar/testing/fixtures.js';
import { missingRecords, nextEvent } from './overview.js';
import { BASE_GROUP, course, curriculum, ELECTIVE_GROUP, GROUP_BASE_ID, GROUP_ELECTIVE_ID } from './testing/fixtures.js';

describe('missingRecords: which course records nobody has entered', () => {
  it('counts a course once when two groups link it, and tells "none" from "not recorded"', () => {
    const shared = BASE_GROUP.courses[2]!;
    expect(missingRecords(curriculum([BASE_GROUP, { ...ELECTIVE_GROUP, courses: [shared] }]))).toEqual({ courses: 3, groups: 2, prerequisites: 1, terms: 2, firstGroupToFill: GROUP_BASE_ID });
  });

  it('names the first group with a gap, and no group when nothing is missing', () => {
    const full = { ...BASE_GROUP, courses: [course('ZZ101', { prerequisites: [], offeringTerms: [1] })] };
    expect(missingRecords(curriculum([full, { ...ELECTIVE_GROUP, courses: [course('ZZ102')] }])).firstGroupToFill).toBe(GROUP_ELECTIVE_ID);
    expect(missingRecords(curriculum([full]))).toMatchObject({ prerequisites: 0, terms: 0, firstGroupToFill: null });
  });
});

describe('nextEvent: the school date that comes next', () => {
  it('keeps a date that is still running, skips a past one, and takes the earliest', () => {
    const running = event({ id: 'e-run', kind: 'exam_period', startsOn: '2026-11-15', endsOn: '2026-11-22', title: 'ZZ' });
    expect(nextEvent([TERM_END, HOLIDAY, running, TERM_START], '2026-11-20')?.id).toBe('e-run');
    expect(nextEvent([TERM_END, HOLIDAY, running], '2026-11-23')?.id).toBe(TERM_END.id);
    expect(nextEvent([TERM_START], '2027-06-01')).toBeNull();
  });
});
