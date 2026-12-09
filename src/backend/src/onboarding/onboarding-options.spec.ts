import { describe, expect, it } from 'vitest';
import { goalTermWindow, isInGoalTermWindow, offeredCohortProblem } from './onboarding-options.js';

describe('offered cohorts, from the data (USER-01b, #427)', () => {
  const offered = new Map([['APCS', [2024, 2025]], ['ZZPROG', [2030]]]);

  it.each([['APCS', 2024], ['APCS', 2025], ['ZZPROG', 2030]])('accepts %s %i, an offered cohort', (program, cohort) => {
    expect(offeredCohortProblem(offered, program, cohort)).toBeNull();
  });

  it.each([
    ['APCS', 2023, 'cohort must be one of 2024, 2025 for APCS'],
    ['APCS', 2026, 'cohort must be one of 2024, 2025 for APCS'],
    ['apcs', 2024, 'program must be one of: APCS, ZZPROG, or null'],
    ['CLC', 2025, 'program must be one of: APCS, ZZPROG, or null'],
    ['toString', 2024, 'program must be one of: APCS, ZZPROG, or null'],
  ])('refuses %s %i, naming what is offered', (program, cohort, problem) => {
    expect(offeredCohortProblem(offered, program, cohort)).toBe(problem);
  });

  it('says so when no program has an offered cohort, instead of an empty list (#480)', () => {
    expect(offeredCohortProblem(new Map(), 'APCS', 2024)).toBe('program must be null: no program has an offered cohort yet');
  });
});

describe('goal term window (B1 §6 item 4)', () => {
  const today = '2026-11-09';

  it('runs from the current term to term 3 eight academic years ahead', () => {
    expect(goalTermWindow(today)).toEqual({ first: { year: 2026, number: 1 }, last: { year: 2034, number: 3 } });
  });

  it.each([
    [{ year: 2026, number: 1 }, true],
    [{ year: 2034, number: 3 }, true],
    [{ year: 2027, number: 3 }, true],
    [{ year: 2025, number: 3 }, false],
    [{ year: 2035, number: 1 }, false],
  ] as const)('%j is in it: %s', (term, inside) => {
    expect(isInGoalTermWindow(term, today)).toBe(inside);
  });

  it('moves with the date: in June the current term is term 3 of the year before', () => {
    expect(isInGoalTermWindow({ year: 2026, number: 2 }, '2027-06-01')).toBe(false);
    expect(isInGoalTermWindow({ year: 2026, number: 3 }, '2027-06-01')).toBe(true);
  });
});
