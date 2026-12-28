import { ConflictException } from '@nestjs/common';
import type { DataSource, EntityManager, Repository } from 'typeorm';
import { describe, expect, it, vi } from 'vitest';
import type { TranscriptEntry } from './transcript-entry.js';
import { TranscriptRow } from './transcript-row.entity.js';
import { TranscriptService } from './transcript.service.js';

const USER = '00000000-0000-4000-8000-000000000001';
const entry: TranscriptEntry = { courseCode: 'ZZ101', courseName: 'Synthetic One', credits: 4, result: 'graded', grade: 8, term: { year: 2025, number: 1 } };
const graded: TranscriptEntry = { courseCode: 'ZZ201', courseName: 'Synthetic Graded', credits: 4, result: 'graded', grade: 7.5, term: { year: 2025, number: 2 } };
const ungraded: TranscriptEntry = { courseCode: 'ZZ202', courseName: 'Synthetic Pass', credits: 2, result: 'pass', grade: null, term: { year: 2026, number: 1 } };
const FIRST_SAVE = new Date('2030-01-01T00:00:00Z');
const THIS_SAVE = new Date('2030-01-02T00:00:00Z');
const toRow = (e: TranscriptEntry) => ({ userId: USER, courseCode: e.courseCode, courseName: e.courseName, credits: e.credits, result: e.result, grade: e.grade, termYear: e.term.year, termNumber: e.term.number }) as TranscriptRow;

function setup(before: TranscriptEntry[]) {
  const savedAt = (createdAt: Date) => (row: TranscriptRow) => ({ ...row, createdAt });
  let table = before.map(toRow).map(savedAt(FIRST_SAVE));
  const lockedRows = { find: vi.fn(async () => table) };
  const tx = {
    query: vi.fn(async () => []),
    getRepository: () => lockedRows,
    delete: vi.fn(async () => { table = []; }),
    insert: vi.fn(async (_: unknown, rows: TranscriptRow[]) => { table = rows.map(savedAt(THIS_SAVE)); }),
  };
  const db = { transaction: async (work: (m: EntityManager) => Promise<unknown>) => work(tx as unknown as EntityManager) } as unknown as DataSource;
  const rows = { find: vi.fn(async () => table) };
  return { service: new TranscriptService(db, rows as unknown as Repository<TranscriptRow>), tx, lockedRows, rows };
}

describe('TranscriptService.replace', () => {
  it('answers with the rows it saved and their time, read inside the save and not after it', async () => {
    const { service, tx, rows } = setup([]);
    await expect(service.replace(USER, [entry])).resolves.toEqual({ rows: [entry], updatedAt: THIS_SAVE });
    expect(rows.find).not.toHaveBeenCalled();
    expect(tx.delete).toHaveBeenCalledOnce();
    expect(tx.insert).toHaveBeenCalledOnce();
  });

  it('reads the rows before and after the save, under the lock, when a listener is registered', async () => {
    const { service, tx, lockedRows } = setup([{ ...entry, grade: 7 }]);
    const listener = vi.fn(async () => {});
    service.onSaved(listener);
    await service.replace(USER, [entry]);
    expect(lockedRows.find).toHaveBeenCalledTimes(2);
    expect(tx.query.mock.invocationCallOrder[0]).toBeLessThan(lockedRows.find.mock.invocationCallOrder[0]!);
    expect(lockedRows.find.mock.invocationCallOrder[0]).toBeLessThan(tx.delete.mock.invocationCallOrder[0]!);
    expect(listener).toHaveBeenCalledWith(tx, { userId: USER, wasEmpty: false, changed: true });
  });

  it('locks the student row FOR NO KEY UPDATE before it writes', async () => {
    const { service, tx } = setup([]);
    await service.replace(USER, [entry]);
    expect(tx.query.mock.calls[0]).toEqual(['SELECT 1 FROM "users" WHERE "id" = $1 FOR NO KEY UPDATE', [USER]]);
    expect(tx.query.mock.invocationCallOrder[0]).toBeLessThan(tx.delete.mock.invocationCallOrder[0]!);
  });

  it('tells a listener nothing once it is removed', async () => {
    const { service } = setup([]);
    const listener = vi.fn(async () => {});
    service.onSaved(listener)();
    await service.replace(USER, [entry]);
    expect(listener).not.toHaveBeenCalled();
  });

  it.each([
    ['an older copy', [graded], new Date('2029-12-31T00:00:00Z')],
    ['an empty copy, when rows are saved now', [graded], null],
    ['a copy with rows, when none is saved now', [], FIRST_SAVE],
  ])('refuses rows edited from %s, and changes nothing', async (_copy, saved, expectedUpdatedAt) => {
    const { service, tx } = setup(saved);
    const listener = vi.fn(async () => {});
    service.onSaved(listener);
    const error = await service.replace(USER, [entry], expectedUpdatedAt).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ConflictException);
    expect((error as ConflictException).getResponse()).toMatchObject({ statusCode: 409, code: 'transcript_changed' });
    expect(tx.delete).not.toHaveBeenCalled();
    expect(tx.insert).not.toHaveBeenCalled();
    expect(listener).not.toHaveBeenCalled();
  });

  it.each([
    ['the saved copy', [graded], new Date(FIRST_SAVE)],
    ['an empty copy, when none is saved', [], null],
    ['a copy the caller does not name', [graded], undefined],
  ])('saves rows edited from %s', async (_copy, saved, expectedUpdatedAt) => {
    const { service } = setup(saved);
    await expect(service.replace(USER, [entry], expectedUpdatedAt)).resolves.toEqual({ rows: [entry], updatedAt: THIS_SAVE });
  });
});

describe('TranscriptService rows', () => {
  it("reads the student's own rows, oldest term first, then by course code and id", async () => {
    const { service, rows } = setup([graded]);
    await service.rowsFor(USER);
    expect(rows.find).toHaveBeenCalledWith({ where: { userId: USER }, order: { termYear: 'ASC', termNumber: 'ASC', courseCode: 'ASC', id: 'ASC' } });
  });

  it('gives back every stored field of a row as an entry, its term built from year and number', async () => {
    const { service } = setup([graded, ungraded]);
    await expect(service.rowsFor(USER)).resolves.toEqual([graded, ungraded]);
  });

  it('says when the rows were saved, and null when none is', async () => {
    await expect(setup([graded]).service.savedFor(USER)).resolves.toEqual({ rows: [graded], updatedAt: FIRST_SAVE });
    await expect(setup([]).service.savedFor(USER)).resolves.toEqual({ rows: [], updatedAt: null });
  });

  it("stores each row with the student's id and its term split into year and number, a missing grade as null", async () => {
    const { service, tx } = setup([]);
    const { grade: _, ...withoutGrade } = ungraded;
    await service.replace(USER, [graded, withoutGrade as TranscriptEntry]);
    expect(tx.delete).toHaveBeenCalledWith(TranscriptRow, { userId: USER });
    expect(tx.insert).toHaveBeenCalledWith(TranscriptRow, [toRow(graded), toRow(ungraded)]);
  });

  it("compares only the student's own rows before and after the save", async () => {
    const { service, lockedRows } = setup([graded]);
    service.onSaved(async () => {});
    await service.replace(USER, [graded]);
    expect(lockedRows.find.mock.calls).toEqual([
      [expect.objectContaining({ where: { userId: USER } })],
      [expect.objectContaining({ where: { userId: USER } })],
    ]);
  });

  it('tells a listener the transcript was empty before a first save, and unchanged after an identical one', async () => {
    const first = setup([]);
    const onFirst = vi.fn(async () => {});
    first.service.onSaved(onFirst);
    await first.service.replace(USER, [graded]);
    expect(onFirst).toHaveBeenCalledWith(first.tx, { userId: USER, wasEmpty: true, changed: true });

    const again = setup([graded, ungraded]);
    const onAgain = vi.fn(async () => {});
    again.service.onSaved(onAgain);
    await again.service.replace(USER, [ungraded, graded]);
    expect(onAgain).toHaveBeenCalledWith(again.tx, { userId: USER, wasEmpty: false, changed: false });
  });
});
