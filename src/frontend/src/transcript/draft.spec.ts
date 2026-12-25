import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it } from 'vitest';
import { shallowRef } from 'vue';
import type { CurriculumCourse } from '../curriculum/api.js';
import type { Transcript, TranscriptRow } from './api.js';
import { autoFill, useTranscriptDraft } from './draft.js';
import { MAX_ROWS } from './rows.js';
import type { PastedRow } from './paste.js';

const course = { name: 'Môn thử', credits: 4 };

describe('autoFill', () => {
  it('fills a row whose name and credits are empty, and remembers what it filled', () => {
    expect(autoFill({ courseName: '', credits: '' }, course, null)).toEqual({ courseName: 'Môn thử', credits: '4', filled: { name: 'Môn thử', credits: '4' } });
  });

  it('treats spaces as empty', () => {
    expect(autoFill({ courseName: '  ', credits: ' ' }, course, null).courseName).toBe('Môn thử');
  });

  it('refills what it filled before when the student has not touched it', () => {
    const previous = { name: 'Môn cũ', credits: '3' };
    expect(autoFill({ courseName: 'Môn cũ', credits: '3' }, course, previous)).toEqual({
      courseName: 'Môn thử',
      credits: '4',
      filled: { name: 'Môn thử', credits: '4' },
    });
  });

  it('keeps what the student edited, and still remembers the earlier fill', () => {
    const previous = { name: 'Môn cũ', credits: '3' };
    expect(autoFill({ courseName: 'Tên riêng', credits: '5' }, course, previous)).toEqual({ courseName: 'Tên riêng', credits: '5', filled: previous });
  });

  it('keeps typed values and remembers nothing when nothing was filled before', () => {
    expect(autoFill({ courseName: 'Tên riêng', credits: '5' }, course, null)).toEqual({ courseName: 'Tên riêng', credits: '5', filled: null });
  });

  it('fills one field and leaves the other the student typed', () => {
    expect(autoFill({ courseName: 'Tên riêng', credits: '' }, course, null)).toEqual({ courseName: 'Tên riêng', credits: '4', filled: { name: undefined, credits: '4' } });
  });

  it('clears a previous fill when the code no longer matches a course', () => {
    const previous = { name: 'Môn cũ', credits: '3' };
    expect(autoFill({ courseName: 'Môn cũ', credits: '3' }, null, previous)).toEqual({ courseName: '', credits: '', filled: null });
  });

  it('keeps edited values when the code no longer matches a course', () => {
    const previous = { name: 'Môn cũ', credits: '3' };
    expect(autoFill({ courseName: 'Tên riêng', credits: '3' }, null, previous)).toEqual({ courseName: 'Tên riêng', credits: '', filled: null });
  });

  it('remembers the name it filled when the student typed the credits', () => {
    expect(autoFill({ courseName: '', credits: '5' }, course, null)).toEqual({ courseName: 'Môn thử', credits: '5', filled: { name: 'Môn thử', credits: undefined } });
  });

  it('leaves a row alone when there is no course and nothing was filled', () => {
    expect(autoFill({ courseName: 'Tên riêng', credits: '5' }, null, null)).toEqual({ courseName: 'Tên riêng', credits: '5', filled: null });
  });
});

const savedRow = (code: string): TranscriptRow => ({ courseCode: code, courseName: 'Môn', credits: 3, result: 'graded', grade: 8, term: { year: 2025, number: 1 } });
const saved = (...codes: string[]): Transcript => ({ rows: codes.map(savedRow), updatedAt: '2026-12-01T00:00:00.000Z' });
const pasted = (count: number): PastedRow[] =>
  Array.from({ length: count }, (_, i) => ({ year: 2025, number: 1, courseCode: `ZZ${i}`, courseName: 'Môn', credits: '3', result: 'graded', grade: '8' }) as PastedRow);

describe('useTranscriptDraft', () => {
  beforeEach(() => setActivePinia(createPinia()));

  const open = (map: ReadonlyMap<string, CurriculumCourse> | null = null) => useTranscriptDraft(shallowRef(map));

  it('is clean after the saved rows are adopted and dirty after an edit', () => {
    const draft = open();
    draft.adoptSaved(saved('ZZ101'));
    expect(draft.dirty.value).toBe(false);
    expect(draft.diff.value).toBeNull();
    draft.rows.value[0]!.courseName = 'Tên khác';
    expect(draft.dirty.value).toBe(true);
    expect(draft.diff.value).toEqual({ added: 0, changed: 1, removed: 0 });
  });

  it.each([
    ['a grade without its decimal', { grade: '8' }],
    ['a grade with a decimal comma', { grade: '8,0' }],
    ['a code in lower case', { courseCode: 'zz101' }],
    ['credits with a leading zero', { credits: '03' }],
    ['spaces around the name', { courseName: ' Môn ' }],
  ])('is clean when a saved value is typed again as %s', (_spelling, typed) => {
    const draft = open();
    draft.adoptSaved(saved('ZZ101'));
    Object.assign(draft.rows.value[0]!, typed);
    expect(draft.dirty.value).toBe(false);
    expect(draft.diff.value).toBeNull();
  });

  it('is clean when the saved rows are pasted again in another order, since a save keeps no order', () => {
    const [first, second] = pasted(2);
    const draft = open();
    draft.adoptSaved(saved('ZZ0', 'ZZ1'));
    draft.replaceWithPasted([second!, first!]);
    expect(draft.dirty.value).toBe(false);
  });

  it('is dirty with an empty new row, although it cannot be saved yet', () => {
    const draft = open();
    draft.adoptSaved(saved('ZZ0'));
    draft.addBlankRow();
    expect(draft.dirty.value).toBe(true);
    expect(draft.diff.value).toEqual({ added: 1, changed: 0, removed: 0 });
  });

  it('is dirty with one saved row twice in place of another', () => {
    const [first] = pasted(1);
    const draft = open();
    draft.adoptSaved(saved('ZZ0', 'ZZ1'));
    draft.replaceWithPasted([first!, first!]);
    expect(draft.dirty.value).toBe(true);
    expect(draft.diff.value).toEqual({ added: 1, changed: 0, removed: 1 });
  });

  it('restores the saved rows on cancel', () => {
    const draft = open();
    draft.adoptSaved(saved('ZZ101'));
    draft.remove(0);
    expect(draft.dirty.value).toBe(true);
    draft.cancel();
    expect(draft.dirty.value).toBe(false);
    expect(draft.rows.value).toHaveLength(1);
  });

  it('adds a blank row and returns its key', () => {
    const draft = open();
    const key = draft.addBlankRow();
    expect(draft.rows.value.at(-1)!.key).toBe(key);
  });

  it('appends pasted rows within the limit', () => {
    const draft = open();
    draft.adoptSaved(saved('ZZ101'));
    expect(draft.appendPasted(pasted(2))).toBe(true);
    expect(draft.rows.value).toHaveLength(3);
  });

  it('refuses to append past the row limit and leaves the rows alone', () => {
    const draft = open();
    draft.adoptSaved(saved('ZZ101'));
    expect(draft.appendPasted(pasted(MAX_ROWS))).toBe(false);
    expect(draft.rows.value).toHaveLength(1);
  });

  it('accepts an append that fills the rows to the limit exactly', () => {
    const draft = open();
    draft.adoptSaved(saved('ZZ101'));
    expect(draft.appendPasted(pasted(MAX_ROWS - 1))).toBe(true);
    expect(draft.rows.value).toHaveLength(MAX_ROWS);
  });

  it('replaces the rows within the limit and refuses past it', () => {
    const draft = open();
    draft.adoptSaved(saved('ZZ101'));
    expect(draft.replaceWithPasted(pasted(MAX_ROWS + 1))).toBe(false);
    expect(draft.rows.value).toHaveLength(1);
    expect(draft.replaceWithPasted(pasted(MAX_ROWS))).toBe(true);
    expect(draft.rows.value).toHaveLength(MAX_ROWS);
  });

  it('fills a blank row from the curriculum, refills while untouched, and clears when the code stops matching', () => {
    const map = new Map([['ZZ101', { code: 'ZZ101', nameVi: 'Môn thử', nameEn: null, credits: 4 } as CurriculumCourse]]);
    const draft = open(map);
    draft.addBlankRow();
    const row = draft.rows.value[0]!;
    row.courseCode = 'ZZ101';
    draft.syncAutoFill(row);
    expect([row.courseName, row.credits]).toEqual(['Môn thử', '4']);
    row.courseCode = 'ZZ999';
    draft.syncAutoFill(row);
    expect([row.courseName, row.credits]).toEqual(['', '']);
  });

  it('does nothing without a curriculum', () => {
    const draft = open();
    draft.addBlankRow();
    const row = draft.rows.value[0]!;
    row.courseCode = 'ZZ101';
    draft.syncAutoFill(row);
    expect([row.courseName, row.credits]).toEqual(['', '']);
  });

  it('is clean and shows no change count before a saved transcript is adopted, even after a paste', () => {
    const draft = open();
    expect(draft.dirty.value).toBe(false);
    draft.appendPasted(pasted(1));
    expect(draft.dirty.value).toBe(true);
    expect(draft.diff.value).toBeNull();
  });

  it('gives every row a different key across saved, blank and pasted rows', () => {
    const draft = open();
    draft.adoptSaved(saved('ZZ101', 'ZZ102'));
    draft.addBlankRow();
    draft.addBlankRow();
    draft.appendPasted(pasted(2));
    draft.addBlankRow();
    draft.addBlankRow();
    const keys = draft.rows.value.map((row) => row.key);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('keeps the place and the key of each row when a save returns them in another order, the same row twice included', () => {
    const draft = open();
    draft.adoptSaved(saved('ZZ102', 'ZZ101', 'ZZ101'));
    const reviewed = draft.rows.value.map(({ key, courseCode }) => ({ key, courseCode }));
    draft.adoptSaved(saved('ZZ101', 'ZZ101', 'ZZ102'), true);
    expect(draft.rows.value.map(({ key, courseCode }) => ({ key, courseCode }))).toEqual(reviewed);
  });

  it('keeps what the student types after the code stopped matching, even when it equals the earlier fill', () => {
    const map = new Map([['ZZ101', { code: 'ZZ101', nameVi: 'Môn thử', nameEn: null, credits: 4 } as CurriculumCourse]]);
    const draft = open(map);
    draft.addBlankRow();
    const row = draft.rows.value[0]!;
    row.courseCode = 'ZZ101';
    draft.syncAutoFill(row);
    row.courseCode = 'ZZ998';
    draft.syncAutoFill(row);
    row.courseName = 'Môn thử';
    row.credits = '4';
    row.courseCode = 'ZZ999';
    draft.syncAutoFill(row);
    expect([row.courseName, row.credits]).toEqual(['Môn thử', '4']);
  });
});
