import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { TranscriptRow } from './api.js';
import { blankRow, diffRows, fromRow, MAX_YEAR, MIN_YEAR, parseCredits, parseGrade, problems, sameRows, toRow, yearChoices, type DraftRow } from './rows.js';

const draft = (overrides: Partial<DraftRow> = {}): DraftRow => ({
  key: 0,
  year: 2025,
  number: 1,
  courseCode: 'ZZ101',
  courseName: 'Môn học thử',
  credits: '4',
  result: 'graded',
  grade: '8.5',
  ...overrides,
});

describe('parseGrade', () => {
  it.each([
    ['8.5', 8.5],
    ['8,5', 8.5],
    [' 10 ', 10],
    ['0', 0],
    ['10.0', 10],
  ])('reads %j as %j', (text, grade) => {
    expect(parseGrade(text)).toBe(grade);
  });

  it.each(['', '8.55', '10.5', '11', '-1', 'abc', '8.', '.5', '1e1'])('refuses %j', (text) => {
    expect(parseGrade(text)).toBeNull();
  });
});

describe('parseCredits', () => {
  it.each([
    ['4', 4],
    ['0', 0],
    ['30', 30],
    [' 3 ', 3],
  ])('reads %j as %j', (text, credits) => {
    expect(parseCredits(text)).toBe(credits);
  });

  it.each(['', '31', '2.5', '-1', 'abc', '100'])('refuses %j', (text) => {
    expect(parseCredits(text)).toBeNull();
  });
});

describe('problems (UC-02 A2)', () => {
  it('finds none in a complete row', () => {
    expect(problems(draft())).toEqual([]);
  });

  it('takes a name of 255 characters, counted as the API counts them, even when each takes two UTF-16 units (#179)', () => {
    expect(problems(draft({ courseName: '😀'.repeat(255) }))).toEqual([]);
  });

  it('takes a code the API will trim and upper-case', () => {
    expect(problems(draft({ courseCode: ' zz101 ' }))).toEqual([]);
  });

  it.each([
    [{ courseCode: '' }, ['courseCode']],
    [{ courseCode: 'ZZ-101' }, ['courseCode']],
    [{ courseCode: 'Z' }, ['courseCode']],
    [{ courseName: '   ' }, ['courseName']],
    [{ courseName: 'x'.repeat(256) }, ['courseName']],
    [{ courseName: '😀'.repeat(256) }, ['courseName']],    [{ credits: '31' }, ['credits']],
    [{ result: '' as const }, ['result']],
    [{ grade: '' }, ['grade']],
    [{ grade: '10.5' }, ['grade']],
    [{ year: 1999 }, ['term']],
    [{ year: 2101 }, ['term']],
  ])('flags %j', (overrides, expected) => {
    expect(problems(draft(overrides))).toEqual(expected);
  });

  it.each(['in_progress', 'exempt', 'pass', 'fail'] as const)('needs no grade for %s (UC-02 A3)', (result) => {
    expect(problems(draft({ result, grade: '' }))).toEqual([]);
  });

  it('lists every problem of a blank row in table order', () => {
    expect(problems(draft({ courseCode: '', courseName: '', credits: '', result: '' }))).toEqual(['courseCode', 'courseName', 'credits', 'result']);
  });
});

describe('toRow and fromRow', () => {
  it('sends the row as the API stores it', () => {
    expect(toRow(draft({ courseCode: ' zz101 ', courseName: ' Môn học thử ', credits: '04', grade: '8,5' }))).toEqual({
      courseCode: 'ZZ101',
      courseName: 'Môn học thử',
      credits: 4,
      result: 'graded',
      grade: 8.5,
      term: { year: 2025, number: 1 },
    });
  });

  it('sends no grade unless graded, even if one was typed before the result changed', () => {
    expect(toRow(draft({ result: 'exempt', grade: '9' })).grade).toBeNull();
  });

  it('round-trips a saved row', () => {
    const saved: TranscriptRow = { courseCode: 'ZZ102', courseName: 'Môn thử 2', credits: 3, result: 'graded', grade: 7, term: { year: 2024, number: 3 } };
    const row = fromRow(saved, 5);
    expect(row).toMatchObject({ key: 5, grade: '7.0', credits: '3', year: 2024, number: 3 });
    expect(toRow(row)).toEqual(saved);
    expect(fromRow({ ...saved, result: 'in_progress', grade: null }, 6).grade).toBe('');
  });
});

describe('blankRow', () => {
  it('starts in the term of the last row, with nothing filled in', () => {
    expect(blankRow(9, [draft({ year: 2024, number: 2 })])).toEqual({ key: 9, year: 2024, number: 2, courseCode: '', courseName: '', credits: '', result: '', grade: '' });
  });

  it('starts in the current academic year when the table is empty', () => {
    expect(blankRow(0, [], new Date(2026, 10, 9)).year).toBe(2026);
    expect(blankRow(0, [], new Date(2026, 2, 1)).year).toBe(2025);
  });
});

describe('blankRow and yearChoices in a browser outside Vietnam', () => {
  const zone = process.env.TZ;
  beforeAll(() => {
    process.env.TZ = 'America/Los_Angeles';
  });
  afterAll(() => {
    if (zone === undefined) delete process.env.TZ;
    else process.env.TZ = zone;
  });

  it('starts the new academic year when September has begun in Vietnam, even if not yet where the browser is', () => {
    const today = new Date('2026-09-01T00:30:00+07:00');
    expect(today.getTimezoneOffset()).not.toBe(-420);
    expect(today.getMonth()).toBe(7);
    expect(blankRow(0, [], today).year).toBe(2026);
  });

  it('offers next year when the new year has begun in Vietnam, even if not yet where the browser is', () => {
    const today = new Date('2027-01-01T00:30:00+07:00');
    expect(today.getFullYear()).toBe(2026);
    expect(yearChoices([], today).at(-1)).toBe(2028);
  });
});

describe('yearChoices', () => {
  it('offers ten years back to next year, plus any year a row has', () => {
    const years = yearChoices([draft({ year: 2005 })], new Date(2026, 10, 9));
    expect(years[0]).toBe(2005);
    expect(years.slice(1)).toEqual([2016, 2017, 2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025, 2026, 2027]);
  });
});

describe('diffRows (UC-02 A5)', () => {
  const base = [
    draft({ key: 1, year: 2024, number: 1, courseCode: 'ZZ101', courseName: 'Môn một', credits: '4', result: 'graded', grade: '8.5' }),
    draft({ key: 2, year: 2025, number: 1, courseCode: 'ZZ102', courseName: 'Môn hai', credits: '3', result: 'in_progress', grade: '' }),
  ];

  it('reports zero counts when rows match canonically', () => {
    expect(diffRows(base, [draft({ ...base[0]!, key: 10, courseCode: ' zz101 ', grade: '8,5' }), draft({ ...base[1]!, key: 11 })])).toEqual({
      added: 0,
      changed: 0,
      removed: 0,
    });
  });

  it('counts added, changed, and removed rows across re-pasted replacements and in-place edits', () => {
    const replaced = [
      draft({ key: 20, year: 2025, number: 1, courseCode: 'ZZ102', courseName: 'Môn hai', credits: '3', result: 'graded', grade: '9.0' }),
      draft({ key: 21, year: 2025, number: 2, courseCode: 'ZZ103', courseName: 'Môn ba', credits: '4', result: 'in_progress', grade: '' }),
    ];
    expect(diffRows(base, replaced)).toEqual({ added: 1, changed: 1, removed: 1 });

    const inPlaceEdited = [
      draft({ ...base[0]!, key: 1, courseCode: 'ZZ109' }),
      base[1]!,
      draft({ key: 3, courseCode: '', courseName: '', credits: '', result: '', grade: '' }),
    ];
    expect(diffRows(base, inPlaceEdited)).toEqual({ added: 1, changed: 1, removed: 0 });
  });
});

describe('problems at the year limits', () => {
  it.each([MIN_YEAR, MAX_YEAR])('takes the year %d', (year) => {
    expect(problems(draft({ year }))).toEqual([]);
  });
});

describe('fromRow without a grade', () => {
  it('leaves the grade empty when the saved row has none', () => {
    const { grade: _grade, ...saved }: TranscriptRow = { courseCode: 'ZZ102', courseName: 'Môn thử 2', credits: 3, result: 'pass', grade: null, term: { year: 2024, number: 3 } };
    expect(fromRow(saved, 0).grade).toBe('');
  });
});

describe('yearChoices at the year limits', () => {
  const JUNE = 5;
  it('offers no year before the first allowed year', () => {
    expect(yearChoices([], new Date(MIN_YEAR, JUNE, 1))[0]).toBe(MIN_YEAR);
  });

  it('offers the last allowed year and none after it', () => {
    expect(yearChoices([], new Date(MAX_YEAR, JUNE, 1)).at(-1)).toBe(MAX_YEAR);
  });
});

describe('diffRows, how rows pair up', () => {
  const row = (key: number, courseCode: string, overrides: Partial<DraftRow> = {}): DraftRow =>
    draft({ key, courseCode, year: 2024, number: 1, courseName: 'Môn', credits: '3', result: 'graded', grade: '7.0', ...overrides });

  it('ignores spaces around the name, a leading zero in the credits and a grade left on an ungraded row', () => {
    const saved = row(1, 'ZZ101', { result: 'pass', grade: '' });
    expect(diffRows([saved], [{ ...saved, courseName: ' Môn ', credits: '03', grade: '7.0' }])).toEqual({ added: 0, changed: 0, removed: 0 });
  });

  it('counts a changed grade as a change', () => {
    expect(diffRows([row(1, 'ZZ101')], [row(1, 'ZZ101', { grade: '8.0' })])).toEqual({ added: 0, changed: 1, removed: 0 });
  });

  it('matches an unchanged row by its key first, so its saved twin can pair with an edited row', () => {
    const edited = row(1, 'ZZ109', { year: 2025, number: 2 });
    expect(diffRows([row(1, 'ZZ101'), row(2, 'ZZ101')], [row(2, 'ZZ101'), edited])).toEqual({ added: 0, changed: 1, removed: 0 });
  });

  it('matches each unchanged row once', () => {
    expect(diffRows([row(1, 'ZZ101'), row(2, 'ZZ101')], [row(1, 'ZZ101')])).toEqual({ added: 0, changed: 0, removed: 1 });
    expect(diffRows([row(1, 'ZZ101'), row(2, 'ZZ101', { grade: '8.0' })], [row(1, 'ZZ101')])).toEqual({ added: 0, changed: 0, removed: 1 });
  });

  it('pairs edited rows by code and term before by key', () => {
    const saved = [row(1, 'ZZ101'), row(2, 'ZZ102')];
    expect(diffRows(saved, [row(2, 'ZZ101', { grade: '8.0' }), row(3, 'ZZ102', { grade: '8.0' })])).toEqual({ added: 0, changed: 2, removed: 0 });
  });

  it.each([
    ['year', { year: 2025 }],
    ['term number', { number: 2 as const }],
  ])('pairs by key, not by code, rows whose %s moved', (_label, moved) => {
    const saved = [row(1, 'ZZ101'), row(2, 'ZZ102')];
    expect(diffRows(saved, [row(2, 'ZZ101', moved), row(3, 'ZZ102', moved)])).toEqual({ added: 1, changed: 1, removed: 1 });
  });

  it('counts a new course in the same term as added, not as a change of a removed one', () => {
    expect(diffRows([row(1, 'ZZ101')], [row(5, 'ZZ105')])).toEqual({ added: 1, changed: 0, removed: 1 });
  });

  it('pairs a course moved to another term by its code', () => {
    expect(diffRows([row(1, 'ZZ101')], [row(9, 'ZZ101', { number: 2 })])).toEqual({ added: 0, changed: 1, removed: 0 });
  });
});

describe('sameRows', () => {
  const first = toRow(draft());
  const second = toRow(draft({ courseCode: 'ZZ102' }));

  it('is true for the same rows in another order, and for no rows on both sides', () => {
    expect(sameRows([first, second], [second, first])).toBe(true);
    expect(sameRows([], [])).toBe(true);
  });

  it.each([
    ['a missing row', [first]],
    ['one more row', [first, second, second]],
    ['another row twice', [first, first]],
    ['one other grade', [first, { ...second, grade: 9 }]],
  ])('is false with %s', (_difference, rows) => {
    expect(sameRows([first, second], rows)).toBe(false);
    expect(sameRows(rows, [first, second])).toBe(false);
  });
});
