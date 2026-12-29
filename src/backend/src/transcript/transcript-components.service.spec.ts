import { NotFoundException } from '@nestjs/common';
import type { DataSource, EntityManager, Repository } from 'typeorm';
import { describe, expect, it, vi } from 'vitest';
import type { ComponentScore } from './component-score.js';
import type { TranscriptSaveListener } from './transcript-change.js';
import { TranscriptComponentScore } from './transcript-component-score.entity.js';
import { TranscriptComponentsService } from './transcript-components.service.js';
import { TranscriptRow } from './transcript-row.entity.js';
import type { TranscriptService } from './transcript.service.js';

const USER = '00000000-0000-4000-8000-000000000001';
const attempt = { courseCode: 'ZZ101', termYear: 2025, termNumber: 1 };
const own = { userId: USER, ...attempt };
const parts: ComponentScore[] = [
  { name: 'Midterm', weight: 30, score: 7.25 },
  { name: 'Final', weight: 70, score: null },
];
const saved = parts.map((part, position) => ({ ...attempt, ...part, position }));
const READ_ORDER = { termYear: 'ASC', termNumber: 'ASC', courseCode: 'ASC', position: 'ASC' };

function setup({ inTranscript = true } = {}) {
  let table: object[] = [];
  const scores = { find: vi.fn(async () => table) };
  const tx = {
    query: vi.fn(async () => []),
    existsBy: vi.fn(async () => inTranscript),
    delete: vi.fn(async () => { table = []; }),
    insert: vi.fn(async (_: unknown, rows: object[]) => { table = rows.map((row) => ({ id: 'synthetic', createdAt: new Date(0), ...row })); }),
    getRepository: () => scores,
  };
  const db = { transaction: async (work: (m: EntityManager) => Promise<unknown>) => work(tx as unknown as EntityManager) } as unknown as DataSource;
  const onSaved = vi.fn<(listener: TranscriptSaveListener) => void>();
  const service = new TranscriptComponentsService(db, scores as unknown as Repository<TranscriptComponentScore>, { onSaved } as unknown as TranscriptService);
  return { service, scores, tx, onSaved };
}

describe('TranscriptComponentsService', () => {
  it('replaces the scores of one attempt under the account lock and answers with them, numbered in order and without the row ids', async () => {
    const { service, tx, scores } = setup();
    await expect(service.replace(USER, attempt, parts)).resolves.toEqual({ components: saved });
    expect(tx.query).toHaveBeenCalledWith('SELECT 1 FROM "users" WHERE "id" = $1 FOR NO KEY UPDATE', [USER]);
    expect(tx.query.mock.invocationCallOrder[0]).toBeLessThan(tx.existsBy.mock.invocationCallOrder[0]!);
    expect(tx.existsBy).toHaveBeenCalledWith(TranscriptRow, own);
    expect(tx.delete).toHaveBeenCalledWith(TranscriptComponentScore, own);
    expect(tx.insert).toHaveBeenCalledWith(TranscriptComponentScore, parts.map((part, position) => ({ ...own, ...part, position })));
    expect(scores.find).toHaveBeenCalledWith({ where: own, order: READ_ORDER });
  });

  it('answers 404 for an attempt outside the transcript and changes nothing', async () => {
    const { service, tx } = setup({ inTranscript: false });
    await expect(service.replace(USER, attempt, parts)).rejects.toBeInstanceOf(NotFoundException);
    expect(tx.delete).not.toHaveBeenCalled();
    expect(tx.insert).not.toHaveBeenCalled();
  });

  it("reads only the student's own scores, in the order of the contract", async () => {
    const { service, scores } = setup();
    await expect(service.savedFor(USER)).resolves.toEqual({ components: [] });
    expect(scores.find).toHaveBeenCalledWith({ where: { userId: USER }, order: READ_ORDER });
  });

  it("deletes the student's scores without a transcript row inside each transcript save", async () => {
    const { service, tx, onSaved } = setup();
    service.onModuleInit();
    await onSaved.mock.calls[0]![0](tx as unknown as EntityManager, { userId: USER, wasEmpty: false, changed: true });
    expect(tx.query).toHaveBeenCalledExactlyOnceWith(expect.stringContaining('DELETE FROM "transcript_component_scores"'), [USER]);
  });
});
