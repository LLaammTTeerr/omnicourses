import { describe, expect, it } from 'vitest';
import * as backendTerms from '../../backend/src/terms/term.js';
import { academicYearOf, currentTerm, DATED_TERM_STARTS, goalTerms, parseTermKey, sameTerm, TERM_NUMBERS, termKey, termName, vietnamDate, weekOneOf } from './terms.js';

const DAY_MS = 86_400_000;

function daysFrom(first: string, last: string): string[] {
  const days: string[] = [];
  for (let t = Date.parse(`${first}T00:00:00Z`); t <= Date.parse(`${last}T00:00:00Z`); t += DAY_MS) days.push(new Date(t).toISOString().slice(0, 10));
  return days;
}

describe('the term table of ADR 0009 the server writes', () => {
  it('has the same dated term starts and term numbers (#426)', () => {
    expect({ DATED_TERM_STARTS, TERM_NUMBERS }).toEqual({ DATED_TERM_STARTS: backendTerms.DATED_TERM_STARTS, TERM_NUMBERS: backendTerms.TERM_NUMBERS });
  });

  it('finds the same current term as the server on every day, the years without a calendar included', () => {
    const disagree = daysFrom('2023-09-01', '2028-09-30').filter((day) => !sameTerm(currentTerm(day), backendTerms.currentTerm(day)));
    expect(disagree).toEqual([]);
  });
});

describe('currentTerm', () => {
  it.each([
    ['2026-05-17', { year: 2025, number: 2 }],
    ['2026-05-18', { year: 2025, number: 3 }],
    ['2026-09-27', { year: 2025, number: 3 }],
    ['2026-09-28', { year: 2026, number: 1 }],
    ['2027-01-03', { year: 2026, number: 1 }],
    ['2027-01-04', { year: 2026, number: 2 }],
  ])('on %s is %j (#426)', (day, term) => {
    expect(currentTerm(day)).toEqual(term);
  });

  it.each(['2026-09-28T00:00', ' 2026-09-28', '28/09/2026', ''])('refuses %j, which is not a calendar day', (day) => {
    expect(() => currentTerm(day)).toThrow(new RangeError(`Not a date: ${day}`));
  });
});

describe('academicYearOf', () => {
  it('is the academic year of the current term on every day (#596)', () => {
    const disagree = daysFrom('2023-09-01', '2028-09-30').filter((day) => academicYearOf(day) !== currentTerm(day).year);
    expect(disagree).toEqual([]);
  });
});

describe('weekOneOf', () => {
  it('gives the Monday a term becomes current on, and says when it is an estimate (#426)', () => {
    expect(weekOneOf({ year: 2025, number: 3 })).toEqual({ day: '2026-05-18', estimated: false });
    expect(weekOneOf({ year: 2027, number: 1 })).toEqual({ day: '2027-09-27', estimated: true });
    for (const term of [{ year: 2025, number: 3 }, { year: 2026, number: 2 }, { year: 2027, number: 3 }] as const) {
      expect(currentTerm(weekOneOf(term).day)).toEqual(term);
    }
  });
});

describe('vietnamDate', () => {
  it('is already the next day in Vietnam at 17:00 UTC', () => {
    expect(vietnamDate(new Date('2026-08-31T17:00:00Z'))).toBe('2026-09-01');
    expect(vietnamDate(new Date('2026-08-31T16:59:59Z'))).toBe('2026-08-31');
  });
});

describe('goalTerms', () => {
  it('runs from the current term to term 3, eight academic years on', () => {
    const terms = goalTerms(new Date('2027-02-10T03:00:00Z'));
    expect(terms[0]).toEqual({ year: 2026, number: 2 });
    expect(terms.at(-1)).toEqual({ year: 2034, number: 3 });
    expect(terms).toHaveLength(2 + 8 * 3);
  });
});

describe('termKey', () => {
  it('round-trips a term and refuses anything else', () => {
    expect(termKey({ year: 2026, number: 3 })).toBe('2026-3');
    expect(parseTermKey('2026-3')).toEqual({ year: 2026, number: 3 });
    expect(parseTermKey('2026-4')).toBeNull();
    expect(parseTermKey('none')).toBeNull();
    expect(parseTermKey('x2026-3')).toBeNull();
    expect(parseTermKey('2026-31')).toBeNull();
  });

  it('compares terms by value', () => {
    expect(sameTerm({ year: 2026, number: 1 }, { year: 2026, number: 1 })).toBe(true);
    expect(sameTerm({ year: 2026, number: 1 }, null)).toBe(false);
    expect(sameTerm(null, { year: 2026, number: 1 })).toBe(false);
  });
});

describe('termName', () => {
  it('names every term by its number, term 3 included (ADR 0009, amended)', () => {
    expect(termName({ year: 2026, number: 3 }, 'vi')).toBe('HK3 2026–2027');
    expect(termName({ year: 2026, number: 1 }, 'en')).toBe('Term 1 2026–2027');
  });
});
