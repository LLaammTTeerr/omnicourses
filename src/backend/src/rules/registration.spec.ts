import { describe, expect, it } from 'vitest';
import { courseRecords } from './attempts.js';
import { checkDirectlyAfter, checkEarliestTerm, earliestTermOf, takenTermOf, termOfStudy } from './registration.js';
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
  const takenIn = (terms: Record<string, ReturnType<typeof term>>) => (code: string) => terms[code] ?? null;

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

  it('reads the term a course was taken in: the passing attempt, the attempt in progress, none for a fail', () => {
    const records = courseRecords([
      graded('ZZT2', 5, 8, term(2025, 2)),
      graded('ZZT1', 10, 3, term(2025, 1)),
      ungraded('ZZT1', 10, 'in_progress', term(2025, 3)),
      graded('ZZT3', 5, 3, term(2025, 3)),
    ]);
    expect(takenTermOf(records.get('ZZT2'))).toEqual(term(2025, 2));
    expect(takenTermOf(records.get('ZZT1'))).toEqual(term(2025, 3));
    expect(takenTermOf(records.get('ZZT3'))).toBeNull();
    expect(takenTermOf(undefined)).toBeNull();
  });
});
