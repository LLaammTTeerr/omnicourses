export const TERM_NUMBERS = [1, 2, 3] as const;
export type TermNumber = (typeof TERM_NUMBERS)[number];
export const LAST_TERM_NUMBER: TermNumber = TERM_NUMBERS[TERM_NUMBERS.length - 1];

export const MIN_ACADEMIC_YEAR = 2000;
export const MAX_ACADEMIC_YEAR = 2100;

export interface Term {
  year: number;
  number: (typeof TERM_NUMBERS)[number];
}

export type TermStarts = readonly [string, string, string];

export const DATED_TERM_STARTS: Readonly<Record<number, TermStarts>> = {
  2024: ['2024-09-30', '2025-01-06', '2025-05-12'],
  2025: ['2025-10-06', '2026-01-12', '2026-05-18'],
  2026: ['2026-09-28', '2027-01-04', '2027-05-10'],
};

export const TERM_CALENDAR_TRAINING_TYPES = ['advanced', 'high_quality'] as const;

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

const shiftYears = (day: string, years: number): string => `${Number(day.slice(0, 4)) + years}${day.slice(4)}`;

const DAY_MS = 86_400_000;
const DAYS_IN_WEEK = 7;
const MONDAY = 1;

function nearestMonday(day: string): string {
  const date = new Date(`${day}T00:00:00Z`);
  const sinceMonday = (date.getUTCDay() - MONDAY + DAYS_IN_WEEK) % DAYS_IN_WEEK;
  const shift = sinceMonday < DAYS_IN_WEEK / 2 ? -sinceMonday : DAYS_IN_WEEK - sinceMonday;
  return new Date(date.getTime() + shift * DAY_MS).toISOString().slice(0, 10);
}

export function termStarts(academicYear: number): TermStarts {
  const dated = DATED_TERM_STARTS[academicYear];
  if (dated) return dated;
  const years = Object.keys(DATED_TERM_STARTS).map(Number);
  const earlier = years.filter((year) => year < academicYear);
  const source = earlier.length ? Math.max(...earlier) : Math.min(...years);
  const estimate = (day: string): string => nearestMonday(shiftYears(day, academicYear - source));
  const [first, second, third] = DATED_TERM_STARTS[source];
  return [estimate(first), estimate(second), estimate(third)];
}

const startsOf = (academicYear: number): [Term, string][] => termStarts(academicYear).map((day, i) => [toTerm(academicYear, TERM_NUMBERS[i]), day]);

export function currentTerm(vietnamDay: string): Term {
  if (!ISO_DAY.test(vietnamDay)) throw new RangeError(`Not a date: ${vietnamDay}`);
  const year = Number(vietnamDay.slice(0, 4));
  const started = [...startsOf(year - 1), ...startsOf(year)].filter(([, day]) => day <= vietnamDay);
  return started[started.length - 1][0];
}

export function compareTerms(left: Term, right: Term): number {
  return left.year - right.year || left.number - right.number;
}

export function termLabel(term: Term): string {
  return `${term.year}–${term.year + 1} term ${term.number}`;
}

export const termKey = (term: Term): string => `${term.year}-${term.number}`;

export const copyTerm = (term: Term): Term => ({ year: term.year, number: term.number });

export const asTermNumber = (number: number): Term['number'] => number as Term['number'];

export const toTerm = (year: number, number: number): Term => ({ year, number: asTermNumber(number) });

export const nextTerm = (term: Term): Term => (term.number === LAST_TERM_NUMBER ? { year: term.year + 1, number: TERM_NUMBERS[0] } : toTerm(term.year, term.number + 1));

export const previousTerm = (term: Term): Term => (term.number === TERM_NUMBERS[0] ? { year: term.year - 1, number: LAST_TERM_NUMBER } : toTerm(term.year, term.number - 1));
