import { describe, expect, it } from 'vitest';
import { academicYearOf } from '../terms.js';
import { academicYearMonths, academicYearOfMonth, addDays, barsOver, datedTermWeeks, isWeekend, monthDays, monthStart, monthWeeks, mondayOf, termWeek, weekBars, weekDays, weekday } from './dates.js';
import { calendar, event, EXAMS, HOLIDAY, REGISTRATION, TERM_END, TERM_START } from './testing/fixtures.js';

const events = calendar().events;

describe('calendar dates', () => {
  it('counts whole days across months and years, Monday first', () => {
    expect(addDays('2026-12-30', 3)).toBe('2027-01-02');
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
    expect(weekday('2026-11-09')).toBe(0);
    expect(weekday('2026-11-15')).toBe(6);
    expect(mondayOf('2026-11-15')).toBe('2026-11-09');
    expect(monthStart('2026-12-15', 1)).toBe('2027-01-01');
    expect(monthStart('2027-01-15', -1)).toBe('2026-12-01');
  });

  it('marks Saturday and Sunday as the weekend, and no other day', () => {
    expect(weekDays('2026-11-09').map(isWeekend)).toEqual([false, false, false, false, false, true, true]);
  });

  it('shows whole weeks for a month: five rows when they fit, six when they do not', () => {
    const november = monthDays('2026-11-01');
    expect(november[0]).toBe('2026-10-26');
    expect(november).toHaveLength(42);
    expect(november.at(-1)).toBe('2026-12-06');
    const february = monthDays('2027-02-01');
    expect(february[0]).toBe('2027-02-01');
    expect(february).toHaveLength(28);
  });

  it('lists the weeks that hold a day of the month', () => {
    expect(monthWeeks('2026-11-01')).toEqual(['2026-10-26', '2026-11-02', '2026-11-09', '2026-11-16', '2026-11-23', '2026-11-30']);
  });

  it('starts the academic year on the first day of term 1 (ADR 0009, #596)', () => {
    expect(academicYearOf('2026-09-01')).toBe(2025);
    expect(academicYearOf('2026-09-27')).toBe(2025);
    expect(academicYearOf('2026-09-28')).toBe(2026);
    expect(academicYearOf('2025-10-05')).toBe(2024);
  });

  it('gives a month the academic year of its last day', () => {
    expect(academicYearOfMonth('2025-09-01')).toBe(2024);
    expect(academicYearOfMonth('2025-10-01')).toBe(2025);
    expect(academicYearOfMonth('2026-09-01')).toBe(2026);
  });

  it('lists every month in one academic year only, with none missing', () => {
    const years = [2023, 2024, 2025, 2026, 2027, 2028];
    const listed = years.flatMap(academicYearMonths);
    expect(listed).toEqual(Array.from(listed, (_, i) => monthStart(listed[0]!, i)));
    for (const year of years) expect(new Set(academicYearMonths(year).map(academicYearOfMonth))).toEqual(new Set([year]));
  });

  it('counts term weeks from the week the term starts, and only inside the term', () => {
    expect(termWeek('2026-09-07', events)).toEqual({ term: { year: 2026, number: 1 }, week: 1, startsOn: '2026-09-07', endsOn: '2027-01-10' });
    expect(termWeek('2026-11-12', events)?.week).toBe(10);
    expect(termWeek('2027-01-10', events)?.week).toBe(18);
    expect(termWeek('2027-01-11', events)).toBeNull();
    expect(termWeek('2026-09-06', events)).toBeNull();
  });

  it('gives no term week without a term start, and ends a term with no end date when its term is over', () => {
    expect(termWeek('2026-11-12', [REGISTRATION, HOLIDAY])).toBeNull();
    expect(termWeek('2026-12-31', [TERM_START])).toEqual({ term: { year: 2026, number: 1 }, week: 17, startsOn: '2026-09-07', endsOn: null });
    expect(termWeek('2027-01-04', [TERM_START])).toBeNull();
  });

  it('counts weeks from the start of a numbered term, never from a start with no term number', () => {
    const unnumbered = event({ id: 'e-unnumbered', kind: 'term_start', term: null, startsOn: '2026-10-01', title: 'Khai giảng thử' });
    expect(termWeek('2026-11-12', [TERM_START, unnumbered, TERM_END])).toEqual({ term: { year: 2026, number: 1 }, week: 10, startsOn: '2026-09-07', endsOn: '2027-01-10' });
  });

  it('ends a term only at the end date of that same term, after it starts', () => {
    const decoys = [
      event({ id: 'e-other-term', kind: 'term_end', term: 2, startsOn: '2026-10-01', title: 'Kết thúc HK2 thử' }),
      event({ id: 'e-other-year', kind: 'term_end', academicYear: 2025, startsOn: '2026-10-01', title: 'Kết thúc HK1 năm trước' }),
      event({ id: 'e-earlier', kind: 'term_end', startsOn: '2026-01-10', title: 'Kết thúc HK1 cũ' }),
    ];
    expect(termWeek('2026-11-12', [TERM_START, ...decoys, TERM_END])?.week).toBe(10);
  });

  it('ends a one-day term on the day it starts', () => {
    const oneDay = [event({ id: 'e-start-28', kind: 'term_start', startsOn: '2026-09-28', title: 'Bắt đầu thử' }), event({ id: 'e-end-28', kind: 'term_end', startsOn: '2026-09-28', title: 'Kết thúc thử' })];
    expect(termWeek('2026-09-28', oneDay)?.week).toBe(1);
    expect(termWeek('2026-10-05', oneDay)).toBeNull();
  });

  it('lists every Monday-to-Sunday week overlapping valid inclusive term bounds, and lists none without an end date', () => {
    expect(datedTermWeeks(termWeek('2026-11-12', events))).toHaveLength(18);
    expect(datedTermWeeks({ term: { year: 2026, number: 1 }, week: 1, startsOn: '2026-09-13', endsOn: '2026-09-14' })).toEqual(['2026-09-07', '2026-09-14']);
    expect(datedTermWeeks({ term: { year: 2026, number: 1 }, week: 1, startsOn: '2026-09-13', endsOn: '2026-09-13' })).toEqual(['2026-09-07']);
    expect(datedTermWeeks({ term: { year: 2026, number: 1 }, week: 1, startsOn: '2026-09-07', endsOn: '2026-09-13' })).toEqual(['2026-09-07']);
    expect(datedTermWeeks({ term: { year: 2026, number: 1 }, week: 1, startsOn: '2026-09-07', endsOn: null })).toBeNull();
    expect(datedTermWeeks(null)).toBeNull();
  });

  it('draws each event of a week once, over the days it covers, and says where it runs past the week', () => {
    const bars = weekBars(events, '2026-11-16');
    expect(bars.map(({ event: { id }, ...place }) => [id, place])).toEqual([
      [REGISTRATION.id, { column: 1, span: 5, lane: 0, beganEarlier: true, runsOn: false }],
      [HOLIDAY.id, { column: 5, span: 1, lane: 1, beganEarlier: false, runsOn: false }],
    ]);
    expect(weekBars([EXAMS], '2026-12-21')).toMatchObject([{ column: 1, span: 7, beganEarlier: false, runsOn: true }]);
    expect(weekBars([EXAMS], '2027-01-04')).toEqual([]);
  });

  it('puts events that share a day in lanes of their own, and reuses a lane that is free again', () => {
    const between = (id: string, startsOn: string, endsOn: string) => event({ id, kind: 'other', startsOn, endsOn, title: id });
    const bars = weekBars([between('a', '2026-11-09', '2026-11-10'), between('b', '2026-11-10', '2026-11-12'), between('c', '2026-11-11', '2026-11-11')], '2026-11-09');
    expect(bars.map(({ event: { id }, lane }) => [id, lane])).toEqual([['a', 0], ['b', 1], ['c', 0]]);
    expect(barsOver(bars, '2026-11-10').map(({ event: { id } }) => id)).toEqual(['a', 'b']);
    expect(barsOver(bars, '2026-11-13')).toEqual([]);
  });
});
