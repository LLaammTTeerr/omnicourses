import { Check, Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from 'typeorm';
import { User } from '../users/user.entity.js';
import { MAX_GRADE, MAX_ROW_CREDITS, TRANSCRIPT_RESULTS, type TranscriptResult } from './transcript-entry.js';
import { NAME_MAX_LENGTH } from '../common/column-limits.js';
import { COURSE_CODE_PATTERN } from '../common/course-code.js';
import { MAX_ACADEMIC_YEAR, MIN_ACADEMIC_YEAR, TERM_NUMBERS } from '../terms/term.js';

@Entity({ name: 'transcript_rows' })
@Index('ix_transcript_rows_user_id', ['userId'])
@Index('idx_transcript_rows_course_code', ['courseCode'])
@Check('ck_transcript_rows_course_code', `"course_code" ~ '${COURSE_CODE_PATTERN.source}'`)
@Check('ck_transcript_rows_credits', `"credits" BETWEEN 0 AND ${MAX_ROW_CREDITS}`)
@Check('ck_transcript_rows_result', `"result" IN (${TRANSCRIPT_RESULTS.map((result) => `'${result}'`).join(', ')})`)
@Check('ck_transcript_rows_grade', `"grade" BETWEEN 0 AND ${MAX_GRADE}`)
@Check('ck_transcript_rows_grade_iff_graded', `("result" = 'graded') = ("grade" IS NOT NULL)`)
@Check('ck_transcript_rows_term_year', `"term_year" BETWEEN ${MIN_ACADEMIC_YEAR} AND ${MAX_ACADEMIC_YEAR}`)
@Check('ck_transcript_rows_term_number', `"term_number" IN (${TERM_NUMBERS.join(', ')})`)
export class TranscriptRow {
  @PrimaryGeneratedColumn('uuid', { primaryKeyConstraintName: 'transcript_rows_pkey' })
  id!: string;

  @Column({ name: 'user_id', type: 'uuid' })
  userId!: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id', foreignKeyConstraintName: 'transcript_rows_user_id_fkey' })
  user!: User;

  @Column({ name: 'course_code', type: 'varchar', length: 20 })
  courseCode!: string;

  @Column({ name: 'course_name', type: 'varchar', length: NAME_MAX_LENGTH })
  courseName!: string;

  @Column({ type: 'smallint' })
  credits!: number;

  @Column({ type: 'varchar', length: 20 })
  result!: TranscriptResult;

  @Column({
    type: 'numeric',
    precision: 3,
    scale: 1,
    nullable: true,
    transformer: { to: (v: number | null) => v, from: (v: string | null) => (v === null ? null : Number(v)) },
  })
  grade!: number | null;

  @Column({ name: 'term_year', type: 'smallint' })
  termYear!: number;

  @Column({ name: 'term_number', type: 'smallint' })
  termNumber!: number;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;
}
