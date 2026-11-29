import { getMetadataArgsStorage } from 'typeorm';
import { describe, expect, it } from 'vitest';
import { MAX_ACADEMIC_YEAR, MIN_ACADEMIC_YEAR, TERM_NUMBERS } from '../terms/term.js';
import { AcademicCalendarEvent, CALENDAR_EVENT_KINDS } from './academic-calendar-event.entity.js';
import { datesProblem } from './academic-calendar.service.js';

describe('datesProblem', () => {
  it('accepts a one-day date and a range within the academic year', () => {
    expect(datesProblem({ academicYear: 2026, startsOn: '2026-09-07', endsOn: '2026-09-07' })).toBeNull();
    expect(datesProblem({ academicYear: 2026, startsOn: '2027-06-01', endsOn: '2027-08-15' })).toBeNull();
  });

  it('refuses an end before the start', () => {
    expect(datesProblem({ academicYear: 2026, startsOn: '2026-09-07', endsOn: '2026-09-06' })?.message).toMatch(/^endsOn: /);
  });

  it('refuses a first day outside the two calendar years of the academic year', () => {
    expect(datesProblem({ academicYear: 2026, startsOn: '2025-12-31', endsOn: '2026-01-02' })?.message).toMatch(/^startsOn: .*2026–2027/);
    expect(datesProblem({ academicYear: 2026, startsOn: '2028-01-01', endsOn: '2028-01-01' })?.message).toMatch(/^startsOn: /);
  });

  it('names the field, the rule and the dates of each problem', () => {
    expect(datesProblem({ academicYear: 2026, startsOn: '2026-09-07', endsOn: '2026-09-06' })).toEqual({
      field: 'endsOn',
      rule: 'endsBeforeStart',
      each: false,
      values: { value: '2026-09-06', against: '2026-09-07' },
      message: 'endsOn: 2026-09-06 is before startsOn 2026-09-07',
    });
    expect(datesProblem({ academicYear: 2026, startsOn: '2028-01-01', endsOn: '2028-01-01' })).toEqual({
      field: 'startsOn',
      rule: 'startsOutsideAcademicYear',
      each: false,
      values: { value: '2028-01-01', academicYear: 2026 },
      message: 'startsOn: 2028-01-01 is outside the academic year 2026–2027',
    });
  });
});

describe('the CHECK constraints of academic_calendar', () => {
  const checkOf = (name: string) => getMetadataArgsStorage().checks.find((check) => check.target === AcademicCalendarEvent && check.name === name)?.expression;

  it('allow exactly the kinds, terms and years the API accepts', () => {
    expect(checkOf('ck_academic_calendar_kind')).toBe(`"kind" IN (${CALENDAR_EVENT_KINDS.map((kind) => `'${kind}'`).join(', ')})`);
    expect(checkOf('ck_academic_calendar_term')).toBe(`"term" IN (${TERM_NUMBERS.join(', ')})`);
    expect(checkOf('ck_academic_calendar_academic_year')).toBe(`"academic_year" BETWEEN ${MIN_ACADEMIC_YEAR} AND ${MAX_ACADEMIC_YEAR}`);
  });
});
