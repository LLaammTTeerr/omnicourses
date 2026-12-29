import { Injectable, type OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, Repository } from 'typeorm';
import { lockAccountRow, ROW_LOCK } from '../users/account-state.js';
import type { ComponentScore, CourseAttempt, SavedComponentScore, SavedComponentScores } from './component-score.js';
import { TranscriptComponentScore } from './transcript-component-score.entity.js';
import { courseAttemptNotFound } from './transcript-errors.js';
import { TranscriptRow } from './transcript-row.entity.js';
import { TranscriptService } from './transcript.service.js';

const DELETE_SCORES_WITHOUT_A_ROW = `
  DELETE FROM "transcript_component_scores" s
  WHERE s."user_id" = $1 AND NOT EXISTS (
    SELECT 1 FROM "transcript_rows" r
    WHERE r."user_id" = s."user_id" AND r."course_code" = s."course_code" AND r."term_year" = s."term_year" AND r."term_number" = s."term_number")`;

@Injectable()
export class TranscriptComponentsService implements OnModuleInit {
  constructor(
    private readonly db: DataSource,
    @InjectRepository(TranscriptComponentScore) private readonly scores: Repository<TranscriptComponentScore>,
    private readonly transcript: TranscriptService,
  ) {}

  onModuleInit(): void {
    this.transcript.onSaved((tx, { userId }) => this.deleteScoresWithoutARow(tx, userId));
  }

  savedFor(userId: string): Promise<SavedComponentScores> {
    return this.read(this.scores, { userId });
  }

  async replace(userId: string, { courseCode, termYear, termNumber }: CourseAttempt, components: ComponentScore[]): Promise<SavedComponentScores> {
    const attempt = { userId, courseCode, termYear, termNumber };
    return this.db.transaction(async (tx) => {
      await lockAccountRow(tx, userId, ROW_LOCK.noKeyUpdate);
      if (!(await tx.existsBy(TranscriptRow, attempt))) throw courseAttemptNotFound();
      await tx.delete(TranscriptComponentScore, attempt);
      await tx.insert(TranscriptComponentScore, components.map(({ name, weight, score }, position) => ({ ...attempt, name, weight, score, position })));
      return this.read(tx.getRepository(TranscriptComponentScore), attempt);
    });
  }

  private async read(repository: Repository<TranscriptComponentScore>, where: { userId: string } & Partial<CourseAttempt>): Promise<SavedComponentScores> {
    const rows = await repository.find({ where, order: { termYear: 'ASC', termNumber: 'ASC', courseCode: 'ASC', position: 'ASC' } });
    return { components: rows.map(toSavedScore) };
  }

  private async deleteScoresWithoutARow(tx: EntityManager, userId: string): Promise<void> {
    await tx.query(DELETE_SCORES_WITHOUT_A_ROW, [userId]);
  }
}

function toSavedScore({ courseCode, termYear, termNumber, name, weight, score, position }: TranscriptComponentScore): SavedComponentScore {
  return { courseCode, termYear, termNumber, name, weight, score, position };
}
