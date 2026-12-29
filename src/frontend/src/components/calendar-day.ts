import { DAY_MS } from '../terms.js';

const ISO_DAY = /^(\d{4})-(\d{1,2})-(\d{1,2})$/;
const DAY_MONTH_YEAR = /^(\d{1,2})\s*[/.-]\s*(\d{1,2})\s*[/.-]\s*(\d{4})$/;
const DAY_NAMED_MONTH_YEAR = /^(\d{1,2})\s+([a-z]{3})[a-z]*\.?,?\s+(\d{4})$/i;
const ENGLISH_MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
export const DAYS_IN_WEEK = 7;
const MONTHS_IN_YEAR = 12;
const ISO_MONTH_LENGTH = 7;

export const utc = (day: string): Date => new Date(`${day}T00:00:00Z`);
const isoOf = (date: Date): string => date.toISOString().slice(0, 10);

function realDay(year: number, month: number, day: number): string | null {
  const iso = `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  const date = utc(iso);
  return !Number.isNaN(date.getTime()) && isoOf(date) === iso ? iso : null;
}

export function parseDay(typed: string): string | null {
  const text = typed.trim();
  const iso = ISO_DAY.exec(text);
  if (iso) return realDay(Number(iso[1]), Number(iso[2]), Number(iso[3]));
  const numeric = DAY_MONTH_YEAR.exec(text);
  if (numeric) return realDay(Number(numeric[3]), Number(numeric[2]), Number(numeric[1]));
  const named = DAY_NAMED_MONTH_YEAR.exec(text);
  if (named) return realDay(Number(named[3]), ENGLISH_MONTHS.indexOf(named[2]!.toLowerCase()) + 1, Number(named[1]));
  return null;
}

export const addDays = (day: string, days: number): string => isoOf(new Date(utc(day).getTime() + days * DAY_MS));

export const monthOf = (day: string): string => day.slice(0, ISO_MONTH_LENGTH);

function lastDayOf(year: number, monthIndex: number): number {
  return new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
}

export function addMonths(day: string, months: number): string {
  const date = utc(day);
  const index = date.getUTCFullYear() * MONTHS_IN_YEAR + date.getUTCMonth() + months;
  const year = Math.floor(index / MONTHS_IN_YEAR);
  const month = index - year * MONTHS_IN_YEAR;
  return isoOf(new Date(Date.UTC(year, month, Math.min(date.getUTCDate(), lastDayOf(year, month)))));
}

export const weekdayIndex = (day: string): number => (utc(day).getUTCDay() + DAYS_IN_WEEK - 1) % DAYS_IN_WEEK;

export const mondayOf = (day: string): string => addDays(day, -weekdayIndex(day));

export function weeksOf(month: string): (string | null)[][] {
  const weeks: (string | null)[][] = [];
  for (let monday = mondayOf(`${month}-01`); monthOf(monday) <= month; monday = addDays(monday, DAYS_IN_WEEK)) {
    weeks.push(Array.from({ length: DAYS_IN_WEEK }, (_, i) => addDays(monday, i)).map((day) => (monthOf(day) === month ? day : null)));
  }
  return weeks;
}

export function clampDay(day: string, min?: string | undefined, max?: string | undefined): string {
  if (min && day < min) return min;
  if (max && day > max) return max;
  return day;
}
