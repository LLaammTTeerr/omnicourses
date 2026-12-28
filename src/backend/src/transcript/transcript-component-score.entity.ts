import { Check, Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn, Unique } from 'typeorm';
import { COURSE_CODE_PATTERN } from '../common/course-code.js';
import { MAX_ACADEMIC_YEAR, MIN_ACADEMIC_YEAR, TERM_NUMBERS } from '../terms/term.js';
import { User } from '../users/user.entity.js';
import { COMPONENT_NAME_MAX_LENGTH, COMPONENT_SCORE_DECIMAL_PLACES, MAX_COMPONENT_SCORE, MIN_COMPONENT_WEIGHT, TOTAL_COMPONENT_WEIGHT } from './component-score.js';

@Entity({ name: 'transcript_component_scores' })
@Unique('uq_transcript_component_scores_attempt_position', ['userId', 'courseCode', 'termYear', 'termNumber', 'position'])
@Index('ix_transcript_component_scores_user_id', ['userId'])
@Check('ck_transcript_component_scores_course_code', `"course_code" ~ '${COURSE_CODE_PATTERN.source}'`)
@Check('ck_transcript_component_scores_term_year', `"term_year" BETWEEN ${MIN_ACADEMIC_YEAR} AND ${MAX_ACADEMIC_YEAR}`)
@Check('ck_transcript_component_scores_term_number', `"term_number" IN (${TERM_NUMBERS.join(', ')})`)
@Check('ck_transcript_component_scores_weight', `"weight" BETWEEN ${MIN_COMPONENT_WEIGHT} AND ${TOTAL_COMPONENT_WEIGHT}`)
@Check('ck_transcript_component_scores_score', `"score" BETWEEN 0 AND ${MAX_COMPONENT_SCORE}`)
@Check('ck_transcript_component_scores_position', `"position" >= 0`)
export class TranscriptComponentScore {
  @PrimaryGeneratedColumn('uuid', { primaryKeyConstraintName: 'transcript_component_scores_pkey' })
  id!: string;

  @Column({ name: 'user_id', type: 'uuid' })
  userId!: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id', foreignKeyConstraintName: 'transcript_component_scores_user_id_fkey' })
  user!: User;

  @Column({ name: 'course_code', type: 'varchar', length: 20 })
  courseCode!: string;

  @Column({ name: 'term_year', type: 'smallint' })
  termYear!: number;

  @Column({ name: 'term_number', type: 'smallint' })
  termNumber!: number;

  @Column({ type: 'varchar', length: COMPONENT_NAME_MAX_LENGTH })
  name!: string;

  @Column({ type: 'smallint' })
  weight!: number;

  @Column({
    type: 'numeric',
    precision: 4,
    scale: COMPONENT_SCORE_DECIMAL_PLACES,
    nullable: true,
    transformer: { to: (v: number | null) => v, from: (v: string | null) => (v === null ? null : Number(v)) },
  })
  score!: number | null;

  @Column({ type: 'smallint' })
  position!: number;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;
}
