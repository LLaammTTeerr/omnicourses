import { describe, expect, it } from 'vitest';
import { courseRecords } from './attempts.js';
import {
  anchorTermOf,
  checkDirectlyAfter,
  checkEarliestTerm,
  checkRegistrationCredits,
  creditsFinishedBy,
  earliestTermOf,
  internshipCourseOf,
  registrationCredits,
  registrationTermOf,
  takenTermsOf,
  termOfStudy,
} from './registration.js';
import { graded, term, ungraded, zzCurriculum, zzRegistrationRules } from './testing/fixtures.js';

const withRules = () => zzCurriculum({ registrationRules: zzRegistrationRules() });

describe('termOfStudy (year Y of cohort C is the academic year C + Y − 1, Thắng, #449)', () => {
  it.each([
    [2024, 4, 2, term(2027, 2)],
    [2025, 4, 2, term(2028, 2)],
    [2024, 3, 3, term(2026, 3)],
    [2024, 1, 1, term(2024, 1)],
  ] as const)('gives cohort %i year %i term %i as %j', (cohort, yearOfStudy, number, expected) => {
    expect(termOfStudy(cohort, { yearOfStudy, number })).toEqual(expected);
  });
});

describe('the earliest term', () => {
  it('turns the earliest term of a course into a term of the cohort, and gives none for a course with no rule', () => {
    expect(earliestTermOf(withRules(), 'ZZT1')).toEqual(term(2025, 2));
    expect(earliestTermOf(withRules(), 'ZZT3')).toBeNull();
    expect(earliestTermOf(withRules(), 'ZZA1')).toBeNull();
  });

  it('refuses a term before the earliest one, and allows that term, a later one, or a course with none', () => {
    expect(checkEarliestTerm(term(2025, 2), term(2025, 1))).toEqual({ status: 'too_early', earliest: term(2025, 2) });
    expect(checkEarliestTerm(term(2025, 2), term(2025, 2))).toEqual({ status: 'allowed' });
    expect(checkEarliestTerm(term(2025, 2), term(2026, 1))).toEqual({ status: 'allowed' });
    expect(checkEarliestTerm(null, term(2020, 1))).toEqual({ status: 'allowed' });
  });
});

describe('the term right after another course', () => {
  const takenIn = (terms: Record<string, ReturnType<typeof term>>) => (code: string) => (terms[code] ? [terms[code]] : []);

  it('allows the term right after the course it follows, across the end of an academic year', () => {
    expect(checkDirectlyAfter(withRules(), 'ZZT3', term(2025, 3), takenIn({ ZZT2: term(2025, 2) }))).toEqual({ status: 'allowed' });
    expect(checkDirectlyAfter(withRules(), 'ZZT3', term(2026, 1), takenIn({ ZZT2: term(2025, 3) }))).toEqual({ status: 'allowed' });
  });

  it('refuses the same term, an earlier one, or one further on, and names the required term', () => {
    const refused = { status: 'not_directly_after', after: 'ZZT2', requiredTerm: term(2025, 3) };
    for (const at of [term(2025, 2), term(2025, 1), term(2026, 1)]) expect(checkDirectlyAfter(withRules(), 'ZZT3', at, takenIn({ ZZT2: term(2025, 2) }))).toEqual(refused);
  });

  it('says nothing when the course it follows is neither planned nor taken, or the course has no such rule', () => {
    expect(checkDirectlyAfter(withRules(), 'ZZT3', term(2026, 1), takenIn({}))).toEqual({ status: 'allowed' });
    expect(checkDirectlyAfter(withRules(), 'ZZT1', term(2026, 1), takenIn({ ZZT2: term(2025, 2) }))).toEqual({ status: 'allowed' });
  });

  it('reads the terms a course was taken in: each passing attempt and each attempt in progress, none for a fail', () => {
    const records = courseRecords([
      graded('ZZT2', 5, 8, term(2025, 2)),
      graded('ZZT1', 10, 3, term(2025, 1)),
      ungraded('ZZT1', 10, 'in_progress', term(2025, 3)),
      graded('ZZT3', 5, 3, term(2025, 3)),
    ]);
    expect(takenTermsOf(records.get('ZZT2'))).toEqual([term(2025, 2)]);
    expect(takenTermsOf(records.get('ZZT1'))).toEqual([term(2025, 3)]);
    expect(takenTermsOf(records.get('ZZT3'))).toEqual([]);
    expect(takenTermsOf(undefined)).toEqual([]);
  });

  it('anchors on the latest term taken up to the term checked, else the first one after it, else none', () => {
    const taken = [term(2026, 2), term(2025, 2)];
    expect(anchorTermOf(taken, term(2026, 3))).toEqual(term(2026, 2));
    expect(anchorTermOf(taken, term(2026, 2))).toEqual(term(2026, 2));
    expect(anchorTermOf(taken, term(2025, 3))).toEqual(term(2025, 2));
    expect(anchorTermOf(taken, term(2025, 1))).toEqual(term(2025, 2));
    expect(anchorTermOf([], term(2025, 1))).toBeNull();
  });
});

describe('the accumulated credits at registration (#449, ADR 0022)', () => {
  const minimum = { credits: 140, from: term(2026, 1) };

  it('registers a course in the term before the one it is placed in, and counts the credits finished by the term before that', () => {
    expect(registrationTermOf(term(2027, 2))).toEqual(term(2027, 1));
    expect(registrationTermOf(term(2027, 1))).toEqual(term(2026, 3));
    expect(creditsFinishedBy(term(2027, 1))).toEqual(term(2026, 3));
  });

  it('counts what counts toward the total: passed courses of the curriculum, without those that count toward no total', () => {
    expect(registrationCredits({ towardTotal: 132 })).toBe(132);
  });

  it('meets the minimum at exactly the minimum, and not one credit below, naming both figures', () => {
    expect(checkRegistrationCredits(minimum, term(2027, 1), 140)).toEqual({ status: 'met' });
    expect(checkRegistrationCredits(minimum, term(2027, 1), 139)).toEqual({ status: 'not_met', credits: 139, limit: 140 });
  });

  it('applies from the first registration term of the minimum, checks nothing before it, and nothing for a course with no minimum', () => {
    expect(checkRegistrationCredits(minimum, term(2026, 1), 0)).toEqual({ status: 'not_met', credits: 0, limit: 140 });
    expect(checkRegistrationCredits(minimum, term(2025, 3), 0)).toEqual({ status: 'not_in_force' });
    expect(checkRegistrationCredits(null, term(2027, 1), 0)).toEqual({ status: 'none' });
  });
});

describe('internshipCourseOf', () => {
  it('names the course the curriculum records as its internship, and none when it records none', () => {
    expect(internshipCourseOf(withRules())).toBe('ZZB2');
    expect(internshipCourseOf(zzCurriculum())).toBeNull();
  });
});
