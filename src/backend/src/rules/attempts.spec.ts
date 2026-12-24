import { describe, expect, it } from 'vitest';
import { attemptPasses, courseRecords, courseStatus, recordAsOf, recordBefore } from './attempts.js';
import { graded, term, ungraded } from './testing/fixtures.js';

const one = (...entries: Parameters<typeof courseRecords>[0]) => [...courseRecords(entries).values()][0]!;

describe('what passes', () => {
  it('passes a grade of 5.0 or more, an exemption and a pass (Điều 11.4, 13.2)', () => {
    expect(attemptPasses(graded('ZZ1', 4, 5))).toBe(true);
    expect(attemptPasses(graded('ZZ1', 4, 4.9))).toBe(false);
    expect(attemptPasses(ungraded('ZZ1', 4, 'exempt'))).toBe(true);
    expect(attemptPasses(ungraded('ZZ1', 4, 'pass'))).toBe(true);
    expect(attemptPasses(ungraded('ZZ1', 4, 'fail'))).toBe(false);
    expect(attemptPasses(ungraded('ZZ1', 4, 'in_progress'))).toBe(false);
  });
});

describe('retakes (Điều 14)', () => {
  it('counts the last attempt: a failed course retaken and passed is passed', () => {
    const r = one(graded('ZZ1', 4, 3, term(2024, 1)), graded('ZZ1', 4, 7, term(2024, 2)));
    expect(r.official?.grade).toBe(7);
    expect(r.passed).toBe(true);
    expect(r.attempts).toHaveLength(2);
  });

  it('counts the last attempt even when an improvement scores lower (Điều 14.2.a)', () => {
    const r = one(graded('ZZ1', 4, 9, term(2024, 1)), graded('ZZ1', 4, 6, term(2025, 1)));
    expect(r.official?.grade).toBe(6);
  });

  it('orders attempts by term, not by transcript order', () => {
    const r = one(graded('ZZ1', 4, 7, term(2025, 1)), graded('ZZ1', 4, 3, term(2024, 2)));
    expect(r.official?.grade).toBe(7);
    expect(r.passed).toBe(true);
  });

  it('keeps a passed course passed while a later improvement is in progress', () => {
    const r = one(graded('ZZ1', 4, 6, term(2024, 1)), ungraded('ZZ1', 4, 'in_progress', term(2025, 1)));
    expect(r.passed).toBe(true);
    expect(r.inProgress).toBe(true);
    expect(r.official?.grade).toBe(6);
  });

  it('marks a failed course being retaken as in progress, not passed', () => {
    const r = one(graded('ZZ1', 4, 2, term(2024, 1)), ungraded('ZZ1', 4, 'in_progress', term(2024, 2)));
    expect(r.passed).toBe(false);
    expect(r.inProgress).toBe(true);
  });

  it('ignores an in-progress row older than a completed attempt', () => {
    const r = one(ungraded('ZZ1', 4, 'in_progress', term(2024, 1)), graded('ZZ1', 4, 8, term(2024, 2)));
    expect(r.inProgress).toBe(false);
  });

  it('takes the worse of two completed attempts in the same term, and flags it', () => {
    const r = one(graded('ZZ1', 4, 8, term(2024, 1)), graded('ZZ1', 4, 4, term(2024, 1)));
    expect(r.official?.grade).toBe(4);
    expect(r.passed).toBe(false);
    expect(r.sameTermAttempts).toBe(true);
    expect(one(ungraded('ZZ1', 4, 'pass', term(2024, 1)), ungraded('ZZ1', 4, 'fail', term(2024, 1))).official?.result).toBe('fail');
    expect(one(ungraded('ZZ1', 4, 'exempt', term(2024, 1)), graded('ZZ1', 4, 9, term(2024, 1))).official?.grade).toBe(9);
    expect(one(graded('ZZ1', 4, 4, term(2024, 1)), ungraded('ZZ1', 4, 'fail', term(2024, 1))).official?.result).toBe('fail');
  });

  it('takes an ungraded fail as worse than a graded 0.0 in the same term, so the 0.0 never enters the GPA', () => {
    expect(one(graded('ZZ1', 4, 0, term(2024, 1)), ungraded('ZZ1', 4, 'fail', term(2024, 1))).official?.result).toBe('fail');
  });

  it.each([
    ['two passes with different credits: fewer credits', ungraded('ZZ1', 2, 'pass'), ungraded('ZZ1', 4, 'pass')],
    ['two exemptions with different credits: fewer credits', ungraded('ZZ1', 2, 'exempt'), ungraded('ZZ1', 4, 'exempt')],
    ['two equal grades with different credits: fewer credits', graded('ZZ1', 2, 7), graded('ZZ1', 4, 7)],
    ['an exemption with fewer credits than a pass: the exemption', ungraded('ZZ1', 3, 'exempt'), ungraded('ZZ1', 4, 'pass')],
    ['a pass and an exemption with the same credits: the pass', ungraded('ZZ1', 4, 'pass'), ungraded('ZZ1', 4, 'exempt')],
  ])('settles two equally bad attempts in one term the same way in either row order, %s (Thắng, 22 Dec 2026, #585)', (_name, counted, other) => {
    for (const r of [one(counted, other), one(other, counted)]) {
      expect(r.official).toBe(counted);
      expect(r.sameTermAttempts).toBe(true);
    }
  });

  it('names a course the same way in either row order of one term', () => {
    const [first, second] = [graded('ZZ1', 4, 7), { ...graded('ZZ1', 4, 7), courseName: 'Another name' }];
    expect(one(first, second).name).toBe(one(second, first).name);
  });

  it('reads a course completed and in progress in the same term by its completed attempt, not as in progress', () => {
    const r = one(graded('ZZ1', 4, 3, term(2024, 1)), ungraded('ZZ1', 4, 'in_progress', term(2024, 1)));
    expect(r.inProgress).toBe(false);
    expect(courseStatus(r)).toBe('failed');
  });

  it('has no official attempt for a course only in progress', () => {
    const r = one(ungraded('ZZ1', 4, 'in_progress'));
    expect(r.official).toBeNull();
    expect(r.passed).toBe(false);
    expect(r.inProgress).toBe(true);
  });

  it('resolves a course as it stood at the end of an earlier term', () => {
    const r = one(graded('ZZ1', 4, 3, term(2024, 1)), graded('ZZ1', 4, 7, term(2024, 2)));
    expect(recordAsOf(r, term(2024, 1))?.passed).toBe(false);
    expect(recordAsOf(r, term(2024, 2))?.passed).toBe(true);
    expect(recordAsOf(r, term(2023, 3))).toBeNull();
  });

  it('resolves a course as it stood before a term, leaving that term out', () => {
    const r = one(graded('ZZ1', 4, 3, term(2024, 1)), graded('ZZ1', 4, 7, term(2024, 2)), ungraded('ZZ1', 4, 'in_progress', term(2025, 1)));
    expect(recordBefore(r, term(2024, 1))).toBeNull();
    expect(recordBefore(r, term(2024, 2))?.passed).toBe(false);
    expect(recordBefore(r, term(2024, 2))?.attempts).toHaveLength(1);
    expect(recordBefore(r, term(2025, 1))?.passed).toBe(true);
    expect(recordBefore(r, term(2025, 1))?.inProgress).toBe(false);
    expect(recordBefore(r, term(2025, 2))?.inProgress).toBe(true);
  });

  it('gives a course passed, in progress or failed status from its record', () => {
    expect(courseStatus(one(graded('ZZ1', 4, 7)))).toBe('passed');
    expect(courseStatus(one(graded('ZZ1', 4, 6, term(2024, 1)), ungraded('ZZ1', 4, 'in_progress', term(2025, 1))))).toBe('passed');
    expect(courseStatus(one(graded('ZZ1', 4, 2, term(2024, 1)), ungraded('ZZ1', 4, 'in_progress', term(2024, 2))))).toBe('in_progress');
    expect(courseStatus(one(ungraded('ZZ1', 4, 'in_progress')))).toBe('in_progress');
    expect(courseStatus(one(graded('ZZ1', 4, 4)))).toBe('failed');
    expect(courseStatus(one(ungraded('ZZ1', 4, 'fail')))).toBe('failed');
  });

  it('takes the name from the latest attempt and sorts courses by code', () => {
    const records = courseRecords([graded('ZZ2', 4, 7), { ...graded('ZZ1', 4, 7, term(2025, 1)), courseName: 'New name' }, graded('ZZ1', 4, 7, term(2024, 1))]);
    expect([...records.keys()]).toEqual(['ZZ1', 'ZZ2']);
    expect(records.get('ZZ1')?.name).toBe('New name');
  });
});
