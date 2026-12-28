import { Check, Column, CreateDateColumn, Entity, PrimaryColumn, UpdateDateColumn } from 'typeorm';
import { NAME_MAX_LENGTH } from '../common/column-limits.js';
import { COURSE_CODE_PATTERN } from '../common/course-code.js';

@Entity({ name: 'courses' })
@Check('ck_courses_code_format', `"code" ~ '${COURSE_CODE_PATTERN.source}'`)
@Check('ck_courses_credits_positive', `"credits" > 0`)
@Check(
  'ck_courses_periods_non_negative',
  `COALESCE("theory_periods", 0) >= 0 AND COALESCE("lab_periods", 0) >= 0 AND COALESCE("exercise_periods", 0) >= 0 AND COALESCE("project_periods", 0) >= 0`,
)
export class Course {
  @PrimaryColumn({ type: 'varchar', length: 20, primaryKeyConstraintName: 'courses_pkey' })
  code!: string;

  @Column({ name: 'name_vi', type: 'varchar', length: NAME_MAX_LENGTH })
  nameVi!: string;

  @Column({ name: 'name_en', type: 'varchar', length: NAME_MAX_LENGTH, nullable: true })
  nameEn!: string | null;

  @Column({ type: 'integer' })
  credits!: number;

  @Column({ name: 'theory_periods', type: 'integer', nullable: true, default: 0 })
  theoryPeriods!: number | null;

  @Column({ name: 'lab_periods', type: 'integer', nullable: true, default: 0 })
  labPeriods!: number | null;

  @Column({ name: 'exercise_periods', type: 'integer', nullable: true, default: 0 })
  exercisePeriods!: number | null;

  @Column({ name: 'project_periods', type: 'integer', nullable: true, default: 0 })
  projectPeriods!: number | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;
}
