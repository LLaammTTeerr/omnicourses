import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, Repository } from 'typeorm';
import { toTerm } from '../terms/term.js';
import { lockAccountRow, ROW_LOCK } from '../users/account-state.js';
import { sameEntries, type TranscriptSaveListener } from './transcript-change.js';
import type { SavedTranscript, TranscriptEntry } from './transcript-entry.js';
import { transcriptChanged } from './transcript-errors.js';
import { TranscriptRow } from './transcript-row.entity.js';

@Injectable()
export class TranscriptService {
  private readonly saveListeners = new Set<TranscriptSaveListener>();

  constructor(
    private readonly db: DataSource,
    @InjectRepository(TranscriptRow) private readonly rows: Repository<TranscriptRow>,
  ) {}

  async rowsFor(userId: string): Promise<TranscriptEntry[]> {
    return (await this.savedFor(userId)).rows;
  }

  async savedFor(userId: string, manager?: EntityManager): Promise<SavedTranscript> {
    const repository = manager?.getRepository(TranscriptRow) ?? this.rows;
    const rows = await repository.find({ where: { userId }, order: { termYear: 'ASC', termNumber: 'ASC', courseCode: 'ASC', id: 'ASC' } });
    return { rows: rows.map(toEntry), updatedAt: rows[0]?.createdAt ?? null };
  }

  onSaved(listener: TranscriptSaveListener): () => void {
    this.saveListeners.add(listener);
    return () => void this.saveListeners.delete(listener);
  }

  async replace(userId: string, rows: TranscriptEntry[], expectedUpdatedAt?: Date | null): Promise<SavedTranscript> {
    return this.db.transaction(async (tx) => {
      await lockAccountRow(tx, userId, ROW_LOCK.noKeyUpdate);
      const before = await this.savedFor(userId, tx);
      if (expectedUpdatedAt !== undefined && before.updatedAt?.getTime() !== expectedUpdatedAt?.getTime()) throw transcriptChanged();
      await tx.delete(TranscriptRow, { userId });
      await tx.insert(TranscriptRow, rows.map((r) => toEntity(userId, r)));
      const after = await this.savedFor(userId, tx);
      const save = { userId, wasEmpty: before.rows.length === 0, changed: !sameEntries(before.rows, after.rows) };
      for (const listener of this.saveListeners) await listener(tx, save);
      return after;
    });
  }
}

function toEntry(row: TranscriptRow): TranscriptEntry {
  return {
    courseCode: row.courseCode,
    courseName: row.courseName,
    credits: row.credits,
    result: row.result,
    grade: row.grade,
    term: toTerm(row.termYear, row.termNumber),
  };
}

function toEntity(userId: string, row: TranscriptEntry): Omit<TranscriptRow, 'id' | 'user' | 'createdAt'> {
  return {
    userId,
    courseCode: row.courseCode,
    courseName: row.courseName,
    credits: row.credits,
    result: row.result,
    grade: row.grade ?? null,
    termYear: row.term.year,
    termNumber: row.term.number,
  };
}
