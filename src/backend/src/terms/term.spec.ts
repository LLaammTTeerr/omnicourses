import { describe, expect, it } from 'vitest';
import { vietnamDate } from '../config/time.js';
import { compareTerms, currentTerm, DATED_TERM_STARTS, nextTerm, previousTerm, termLabel, termStarts } from './term.js';

const MONDAY = 1;
const DAY_MS = 86_400_000;
const TERM_1_LEAD_DAYS = 30;

const academicYearDueBy = (now: Date): number => currentTerm(vietnamDate(new Date(now.getTime() + TERM_1_LEAD_DAYS * DAY_MS))).year;

describe('the dated term starts (#426)', () => {
  it('are the week-1 Mondays of the CTDA academic-year plans 2024–2025, 2025–2026 and 2026–2027 (provisional)', () => {
    expect(DATED_TERM_STARTS).toEqual({
      2024: ['2024-09-30', '2025-01-06', '2025-05-12'],
      2025: ['2025-10-06', '2026-01-12', '2026-05-18'],
      2026: ['2026-09-28', '2027-01-04', '2027-05-10'],
    });
    for (const day of Object.values(DATED_TERM_STARTS).flat()) expect(new Date(`${day}T00:00:00Z`).getUTCDay(), day).toBe(MONDAY);
  });

  it('estimates a year without a calendar from the latest earlier year with one: same day and month, moved to the nearest Monday', () => {
    expect(termStarts(2026)).toEqual(['2026-09-28', '2027-01-04', '2027-05-10']);
    expect(termStarts(2027)).toEqual(['2027-09-27', '2028-01-03', '2028-05-08']);
    expect(termStarts(2028)).toEqual(['2028-09-25', '2029-01-01', '2029-05-07']);
    expect(termStarts(2031)).toEqual(['2031-09-29', '2032-01-05', '2032-05-10']);
  });

  it('estimates a year before every calendar from the first year with one', () => {
    expect(termStarts(2023)).toEqual(['2023-10-02', '2024-01-08', '2024-05-13']);
  });

  it('estimates only Mondays, as the plans start every term', () => {
    for (let year = 2015; year <= 2040; year++) {
      for (const day of termStarts(year)) expect(new Date(`${day}T00:00:00Z`).getUTCDay(), day).toBe(MONDAY);
    }
  });

  it(`asks for a year's dates from ${TERM_1_LEAD_DAYS} days before its estimated week 1, in Vietnam time: 2027–2028 from 28/08/2027`, () => {
    expect(academicYearDueBy(new Date('2027-08-27T16:59:00Z'))).toBe(2026);
    expect(academicYearDueBy(new Date('2027-08-27T17:00:00Z'))).toBe(2027);
  });

  it(`has the dated starts of the academic year whose week 1 is at most ${TERM_1_LEAD_DAYS} days away, so the estimate is never used unnoticed (#426)`, () => {
    const year = academicYearDueBy(new Date());
    expect(DATED_TERM_STARTS[year], `Add the CTDA plan for ${year}–${year + 1} to DATED_TERM_STARTS in src/backend/src/terms/term.ts and src/frontend/src/terms.ts (ADR 0009, amendment of 10 December 2026)`).toBeDefined();
  });
});

describe('currentTerm: a term is current from its week 1 until the next term starts (#426)', () => {
  it.each([
    ['2024-09-29', { year: 2023, number: 3 }],
    ['2024-09-30', { year: 2024, number: 1 }],
    ['2025-01-05', { year: 2024, number: 1 }],
    ['2025-01-06', { year: 2024, number: 2 }],
    ['2025-05-11', { year: 2024, number: 2 }],
    ['2025-05-12', { year: 2024, number: 3 }],
    ['2025-10-05', { year: 2024, number: 3 }],
    ['2025-10-06', { year: 2025, number: 1 }],
    ['2026-01-03', { year: 2025, number: 1 }],
    ['2026-01-12', { year: 2025, number: 2 }],
    ['2026-05-17', { year: 2025, number: 2 }],
    ['2026-05-18', { year: 2025, number: 3 }],
    ['2026-05-31', { year: 2025, number: 3 }],
    ['2026-09-27', { year: 2025, number: 3 }],
    ['2026-09-28', { year: 2026, number: 1 }],
    ['2026-12-31', { year: 2026, number: 1 }],
    ['2027-01-04', { year: 2026, number: 2 }],
    ['2027-05-10', { year: 2026, number: 3 }],
  ])('on %s is %j', (day, term) => {
    expect(currentTerm(day)).toEqual(term);
  });

  it.each([
    ['2027-09-26', { year: 2026, number: 3 }],
    ['2027-09-27', { year: 2027, number: 1 }],
    ['2028-01-02', { year: 2027, number: 1 }],
    ['2028-01-03', { year: 2027, number: 2 }],
    ['2028-05-07', { year: 2027, number: 2 }],
    ['2028-05-08', { year: 2027, number: 3 }],
  ])('on %s, in a year without a calendar, is %j', (day, term) => {
    expect(currentTerm(day)).toEqual(term);
  });

  it('refuses a value that is not a date', () => {
    expect(() => currentTerm('soon')).toThrow(RangeError);
  });
});

describe('compareTerms', () => {
  it('orders by academic year, then by term number', () => {
    expect(compareTerms({ year: 2026, number: 3 }, { year: 2027, number: 1 })).toBeLessThan(0);
    expect(compareTerms({ year: 2027, number: 2 }, { year: 2027, number: 1 })).toBeGreaterThan(0);
    expect(compareTerms({ year: 2027, number: 2 }, { year: 2027, number: 2 })).toBe(0);
  });
});

describe('termLabel', () => {
  it('names the academic year and the term number, without calling term 3 summer', () => {
    expect(termLabel({ year: 2026, number: 3 })).toBe('2026–2027 term 3');
  });
});

describe('nextTerm', () => {
  it.each([
    [{ year: 2026, number: 1 }, { year: 2026, number: 2 }],
    [{ year: 2026, number: 2 }, { year: 2026, number: 3 }],
    [{ year: 2026, number: 3 }, { year: 2027, number: 1 }],
  ] as const)('follows %j with %j', (term, next) => {
    expect(nextTerm(term)).toEqual(next);
  });
});

describe('previousTerm', () => {
  it.each([
    [{ year: 2026, number: 3 }, { year: 2026, number: 2 }],
    [{ year: 2026, number: 2 }, { year: 2026, number: 1 }],
    [{ year: 2026, number: 1 }, { year: 2025, number: 3 }],
  ] as const)('precedes %j with %j, and nextTerm undoes it', (term, previous) => {
    expect(previousTerm(term)).toEqual(previous);
    expect(nextTerm(previousTerm(term))).toEqual(term);
  });
});
