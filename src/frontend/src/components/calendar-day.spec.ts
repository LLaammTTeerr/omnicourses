import { describe, expect, it } from 'vitest';
import { addMonths, clampDay, mondayOf, parseDay, weeksOf } from './calendar-day.js';

describe('parseDay', () => {
  it.each([
    ['07/09/2026', '2026-09-07'],
    ['7/9/2026', '2026-09-07'],
    ['7-9-2026', '2026-09-07'],
    ['7.9.2026', '2026-09-07'],
    [' 2026-09-07 ', '2026-09-07'],
    ['7 Sep 2026', '2026-09-07'],
    ['7 September 2026', '2026-09-07'],
    ['29/02/2028', '2028-02-29'],
  ])('reads %s', (typed, day) => {
    expect(parseDay(typed)).toBe(day);
  });

  it.each(['', '31/02/2026', '29/02/2027', '7/13/2026', '7/9/26', '7 Zzz 2026', '7/9'])('refuses "%s"', (typed) => {
    expect(parseDay(typed)).toBeNull();
  });
});

describe('the calendar', () => {
  it('starts each week on Monday and leaves days of other months out', () => {
    const weeks = weeksOf('2026-09');
    expect(weeks[0]).toEqual([null, '2026-09-01', '2026-09-02', '2026-09-03', '2026-09-04', '2026-09-05', '2026-09-06']);
    expect(weeks.at(-1)).toEqual(['2026-09-28', '2026-09-29', '2026-09-30', null, null, null, null]);
    expect(weeksOf('2027-02')).toHaveLength(4);
    expect(weeksOf('2026-12').flat().filter(Boolean)).toHaveLength(31);
  });

  it('keeps the day inside a shorter month and crosses the year', () => {
    expect(addMonths('2026-01-31', 1)).toBe('2026-02-28');
    expect(addMonths('2026-12-15', 1)).toBe('2027-01-15');
    expect(addMonths('2026-01-15', -1)).toBe('2025-12-15');
    expect(mondayOf('2026-09-06')).toBe('2026-08-31');
  });

  it('keeps a day inside its limits', () => {
    expect(clampDay('2026-01-01', '2026-02-01', '2026-03-01')).toBe('2026-02-01');
    expect(clampDay('2026-04-01', '2026-02-01', '2026-03-01')).toBe('2026-03-01');
    expect(clampDay('2026-04-01')).toBe('2026-04-01');
  });
});
