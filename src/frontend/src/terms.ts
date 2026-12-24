import type { TermDto } from './api-contract.generated.js';
import type { Lang } from './locale.js';

export type Term = TermDto;
export const TERM_NUMBERS = [1, 2, 3] as const satisfies readonly Term['number'][];

type TermStarts = readonly [string, string, string];

export const DATED_TERM_STARTS: Readonly<Record<number, TermStarts>> = {
  2024: ['2024-09-30', '2025-01-06', '2025-05-12'],
  2025: ['2025-10-06', '2026-01-12', '2026-05-18'],
  2026: ['2026-09-28', '2027-01-04', '2027-05-10'],
};

export const ACADEMIC_YEAR_FIRST_MONTH = 9;

export const GOAL_YEARS_AHEAD = 8;

const VIETNAM_UTC_PLUS_7_MS = 7 * 3_600_000;

export function vietnamDate(now: Date): string {
  return new Date(now.getTime() + VIETNAM_UTC_PLUS_7_MS).toISOString().slice(0, 10);
}

export const currentTermNow = (): Term => currentTerm(vietnamDate(new Date()));

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

const shiftYears = (day: string, years: number): string => `${Number(day.slice(0, 4)) + years}${day.slice(4)}`;

export const DAY_MS = 86_400_000;
const DAYS_IN_WEEK = 7;
const MONDAY = 1;

function nearestMonday(day: string): string {
  const date = new Date(`${day}T00:00:00Z`);
  const sinceMonday = (date.getUTCDay() - MONDAY + DAYS_IN_WEEK) % DAYS_IN_WEEK;
  const shift = sinceMonday < DAYS_IN_WEEK / 2 ? -sinceMonday : DAYS_IN_WEEK - sinceMonday;
  return new Date(date.getTime() + shift * DAY_MS).toISOString().slice(0, 10);
}

function termStarts(academicYear: number): TermStarts {
  const dated = DATED_TERM_STARTS[academicYear];
  if (dated) return dated;
  const years = Object.keys(DATED_TERM_STARTS).map(Number);
  const earlier = years.filter((year) => year < academicYear);
  const source = earlier.length ? Math.max(...earlier) : Math.min(...years);
  const estimate = (day: string): string => nearestMonday(shiftYears(day, academicYear - source));
  const [first, second, third] = DATED_TERM_STARTS[source]!;
  return [estimate(first), estimate(second), estimate(third)];
}

export interface WeekOne {
  day: string;
  estimated: boolean;
}

export const weekOneOf = ({ year, number }: Term): WeekOne => ({ day: termStarts(year)[number - 1]!, estimated: DATED_TERM_STARTS[year] === undefined });

const startsOf = (academicYear: number): [Term, string][] => termStarts(academicYear).map((day, i) => [{ year: academicYear, number: TERM_NUMBERS[i]! }, day]);

export function currentTerm(vietnamDay: string): Term {
  if (!ISO_DAY.test(vietnamDay)) throw new RangeError(`Not a date: ${vietnamDay}`);
  const year = Number(vietnamDay.slice(0, 4));
  const started = [...startsOf(year - 1), ...startsOf(year)].filter(([, day]) => day <= vietnamDay);
  return started[started.length - 1]![0];
}

export const academicYearStart = (year: number): string => `${year}-${String(ACADEMIC_YEAR_FIRST_MONTH).padStart(2, '0')}-01`;

export function academicYearOf(vietnamDay: string): number {
  const [year, month] = vietnamDay.split('-').map(Number) as [number, number];
  return month >= ACADEMIC_YEAR_FIRST_MONTH ? year : year - 1;
}

export const sameTerm = (a: Term | null, b: Term | null): boolean => a !== null && b !== null && a.year === b.year && a.number === b.number;

export function goalTerms(now: Date = new Date()): Term[] {
  const first = currentTerm(vietnamDate(now));
  const terms: Term[] = [];
  for (let year = first.year; year <= first.year + GOAL_YEARS_AHEAD; year++) {
    for (const number of TERM_NUMBERS) if (year > first.year || number >= first.number) terms.push({ year, number });
  }
  return terms;
}

export const termKey = (term: Term): string => `${term.year}-${term.number}`;
export function parseTermKey(key: string): Term | null {
  const match = /^(\d{4})-([123])$/.exec(key);
  return match ? { year: Number(match[1]), number: Number(match[2]) as Term['number'] } : null;
}

export function termName(term: Term, lang: Lang): string {
  return `${lang === 'vi' ? 'HK' : 'Term '}${term.number} ${term.year}–${term.year + 1}`;
}
