import { validate } from 'class-validator';
import { describe, expect, it } from 'vitest';
import { fieldsOf, isCalendarDate, IsNumberRoundedTo, trimString, yearOf } from './field-validators.js';

describe('isCalendarDate', () => {
  it('accepts a YYYY-MM-DD date that exists, leap days included', () => {
    for (const d of ['2026-09-07', '2028-02-29', '2026-12-31', '2027-01-01']) expect(isCalendarDate(d)).toBe(true);
  });

  it('refuses a date that does not exist', () => {
    for (const d of ['2026-02-29', '2026-02-30', '2026-13-01', '2026-00-10', '2026-04-31', '2026-01-00']) expect(isCalendarDate(d)).toBe(false);
  });

  it('refuses timestamps, other shapes and non-strings', () => {
    for (const d of ['2026-09-07T00:00:00Z', '2026-9-7', '07/09/2026', '20260907', ' 2026-09-07', '', 2026, null, undefined, new Date()]) expect(isCalendarDate(d)).toBe(false);
  });

  it('refuses a date inside an array, as a repeated query parameter sends it', () => {
    expect(isCalendarDate(['2026-01-01'])).toBe(false);
  });

  it('refuses a year before 100, which Date.UTC would read as 19xx', () => {
    expect(isCalendarDate('0050-01-01')).toBe(false);
  });

  it('reads the calendar year', () => {
    expect(yearOf('2027-01-15')).toBe(2027);
  });
});

describe('trimString', () => {
  it('composes Vietnamese typed in decomposed form (NFD), so it is the same text as typed composed', () => {
    const composed = 'Tự chọn';
    expect(trimString({ value: ` ${composed.normalize('NFD')} ` } as never)).toBe(composed);
  });
});

describe('IsNumberRoundedTo', () => {
  class OneDecimal {
    @IsNumberRoundedTo(1)
    value!: unknown;
  }
  const passes = async (value: unknown) => (await validate(Object.assign(new OneDecimal(), { value }))).length === 0;

  it('accepts a number with at most that many decimal places, however JavaScript writes it', async () => {
    for (const value of [8, 8.5, 1.1, 0, -0.5, 1e21]) expect(await passes(value)).toBe(true);
  });

  it('refuses more decimal places, numbers too small to write without an exponent, NaN, Infinity and non-numbers, without throwing', async () => {
    for (const value of [7.25, 0.1 + 0.2, 1e-7, Number.MIN_VALUE, NaN, Infinity, '8.5', null]) expect(await passes(value)).toBe(false);
  });
});

describe('fieldsOf', () => {
  interface Body {
    nameVi?: string;
    offered?: boolean;
  }

  it('lists the fields in the order they are written', () => {
    expect(fieldsOf<Body>({ nameVi: true, offered: true })).toEqual(['nameVi', 'offered']);
    expect(fieldsOf<Body>({ offered: true, nameVi: true })).toEqual(['offered', 'nameVi']);
  });

  it('does not compile when a field of the body is left out', () => {
    // @ts-expect-error
    expect(fieldsOf<Body>({ nameVi: true })).toEqual(['nameVi']);
  });
});
