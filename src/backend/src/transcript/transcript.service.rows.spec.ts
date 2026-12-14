import type { DataSource, EntityManager, Repository } from 'typeorm';
import { describe, expect, it, vi } from 'vitest';
import type { TranscriptEntry } from './transcript-entry.js';
import { TranscriptRow } from './transcript-row.entity.js';
import { TranscriptService } from './transcript.service.js';

const USER = '00000000-0000-4000-8000-000000000002';
const graded: TranscriptEntry = { courseCode: 'ZZ201', courseName: 'Synthetic Graded', credits: 4, result: 'graded', grade: 7.5, term: { year: 2025, number: 2 } };
const ungraded: TranscriptEntry = { courseCode: 'ZZ202', courseName: 'Synthetic Pass', credits: 2, result: 'pass', grade: null, term: { year: 2026, number: 1 } };
const toRow = (e: TranscriptEntry) => ({ userId: USER, courseCode: e.courseCode, courseName: e.courseName, credits: e.credits, result: e.result, grade: e.grade, termYear: e.term.year, termNumber: e.term.number }) as TranscriptRow;

function setup(before: TranscriptEntry[]) {
  let table = before.map(toRow);
  const tx = {
    query: vi.fn(async () => []),
    findBy: vi.fn(async () => table),
    delete: vi.fn(async () => { table = []; }),
    insert: vi.fn(async (_: unknown, rows: TranscriptRow[]) => { table = rows; }),
  };
  const db = { transaction: async (work: (m: EntityManager) => Promise<void>) => work(tx as unknown as EntityManager) } as unknown as DataSource;
  const rows = { find: vi.fn(async () => table) };
  return { service: new TranscriptService(db, rows as unknown as Repository<TranscriptRow>), tx, rows };
}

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

  it("stores each row with the student's id and its term split into year and number, a missing grade as null", async () => {
    const { service, tx } = setup([]);
    const { grade: _, ...withoutGrade } = ungraded;
    await service.replace(USER, [graded, withoutGrade as TranscriptEntry]);
    expect(tx.delete).toHaveBeenCalledWith(TranscriptRow, { userId: USER });
    expect(tx.insert).toHaveBeenCalledWith(TranscriptRow, [toRow(graded), toRow(ungraded)]);
  });

  it("compares only the student's own rows before and after the save", async () => {
    const { service, tx } = setup([graded]);
    service.onSaved(async () => {});
    await service.replace(USER, [graded]);
    expect(tx.findBy.mock.calls).toEqual([
      [TranscriptRow, { userId: USER }],
      [TranscriptRow, { userId: USER }],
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
