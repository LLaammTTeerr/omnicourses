import { Check, Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, OneToMany, PrimaryColumn, UpdateDateColumn } from 'typeorm';
import { MAX_ACADEMIC_YEAR, MIN_ACADEMIC_YEAR, TERM_NUMBERS } from '../terms/term.js';
import { Course } from './course.entity.js';
import { Curriculum } from './curriculum.entity.js';

@Entity({ name: 'course_prerequisite_lists' })
@Index('ix_course_prerequisite_lists_course_code', ['courseCode'])
export class CoursePrerequisiteList {
  @PrimaryColumn({ name: 'curriculum_id', type: 'uuid', primaryKeyConstraintName: 'course_prerequisite_lists_pkey' })
  curriculumId!: string;

  @PrimaryColumn({ name: 'course_code', type: 'varchar', length: 20, primaryKeyConstraintName: 'course_prerequisite_lists_pkey' })
  courseCode!: string;

  @ManyToOne(() => Curriculum, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'curriculum_id', foreignKeyConstraintName: 'course_prerequisite_lists_curriculum_id_fkey' })
  curriculum!: Curriculum;

  @ManyToOne(() => Course, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'course_code', foreignKeyConstraintName: 'course_prerequisite_lists_course_code_fkey' })
  course!: Course;

  @OneToMany(() => CoursePrerequisite, (p) => p.list)
  prerequisites!: CoursePrerequisite[];

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;
}

@Entity({ name: 'course_prerequisites' })
@Check('ck_course_prerequisites_not_self', `"prerequisite_code" <> "course_code"`)
@Index('ix_course_prerequisites_prerequisite', ['curriculumId', 'prerequisiteCode'])
@Index('ix_course_prerequisites_prerequisite_code', ['prerequisiteCode'])
export class CoursePrerequisite {
  @PrimaryColumn({ name: 'curriculum_id', type: 'uuid', primaryKeyConstraintName: 'course_prerequisites_pkey' })
  curriculumId!: string;

  @PrimaryColumn({ name: 'course_code', type: 'varchar', length: 20, primaryKeyConstraintName: 'course_prerequisites_pkey' })
  courseCode!: string;

  @PrimaryColumn({ name: 'prerequisite_code', type: 'varchar', length: 20, primaryKeyConstraintName: 'course_prerequisites_pkey' })
  prerequisiteCode!: string;

  @ManyToOne(() => CoursePrerequisiteList, (list) => list.prerequisites, { onDelete: 'CASCADE' })
  @JoinColumn([
    { name: 'curriculum_id', referencedColumnName: 'curriculumId', foreignKeyConstraintName: 'course_prerequisites_curriculum_id_course_code_fkey' },
    { name: 'course_code', referencedColumnName: 'courseCode' },
  ])
  list!: CoursePrerequisiteList;

  @ManyToOne(() => Course, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'prerequisite_code', foreignKeyConstraintName: 'course_prerequisites_prerequisite_code_fkey' })
  prerequisite!: Course;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;
}

@Entity({ name: 'course_offering_terms' })
@Check('ck_course_offering_terms_term_number', `"term_number" IN (${TERM_NUMBERS.join(', ')})`)
@Index('ix_course_offering_terms_course_code', ['courseCode'])
export class CourseOfferingTerm {
  @PrimaryColumn({ name: 'curriculum_id', type: 'uuid', primaryKeyConstraintName: 'course_offering_terms_pkey' })
  curriculumId!: string;

  @PrimaryColumn({ name: 'course_code', type: 'varchar', length: 20, primaryKeyConstraintName: 'course_offering_terms_pkey' })
  courseCode!: string;

  @PrimaryColumn({ name: 'term_number', type: 'smallint', primaryKeyConstraintName: 'course_offering_terms_pkey' })
  termNumber!: number;

  @ManyToOne(() => Curriculum, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'curriculum_id', foreignKeyConstraintName: 'course_offering_terms_curriculum_id_fkey' })
  curriculum!: Curriculum;

  @ManyToOne(() => Course, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'course_code', foreignKeyConstraintName: 'course_offering_terms_course_code_fkey' })
  course!: Course;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;
}

@Entity({ name: 'course_registration_rules' })
@Check('ck_course_registration_rules_earliest_pair', `("earliest_year_of_study" IS NULL) = ("earliest_term_number" IS NULL)`)
@Check('ck_course_registration_rules_earliest_year', `"earliest_year_of_study" >= 1`)
@Check('ck_course_registration_rules_earliest_term_number', `"earliest_term_number" IN (${TERM_NUMBERS.join(', ')})`)
@Check(
  'ck_course_registration_rules_credits_triple',
  `("accumulated_credits_min" IS NULL) = ("credits_min_from_year" IS NULL) AND ("accumulated_credits_min" IS NULL) = ("credits_min_from_term_number" IS NULL)`,
)
@Check('ck_course_registration_rules_credits_min', `"accumulated_credits_min" > 0`)
@Check('ck_course_registration_rules_credits_from_year', `"credits_min_from_year" BETWEEN ${MIN_ACADEMIC_YEAR} AND ${MAX_ACADEMIC_YEAR}`)
@Check('ck_course_registration_rules_credits_from_term_number', `"credits_min_from_term_number" IN (${TERM_NUMBERS.join(', ')})`)
@Check('ck_course_registration_rules_directly_after_other_course', `"directly_after_course_code" <> "course_code"`)
@Index('ix_course_registration_rules_course_code', ['courseCode'])
@Index('ix_course_registration_rules_directly_after_course_code', ['directlyAfterCourseCode'])
@Index('ux_course_registration_rules_one_internship', ['curriculumId'], { unique: true, where: `"is_internship"` })
export class CourseRegistrationRule {
  @PrimaryColumn({ name: 'curriculum_id', type: 'uuid', primaryKeyConstraintName: 'course_registration_rules_pkey' })
  curriculumId!: string;

  @PrimaryColumn({ name: 'course_code', type: 'varchar', length: 20, primaryKeyConstraintName: 'course_registration_rules_pkey' })
  courseCode!: string;

  @Column({ name: 'earliest_year_of_study', type: 'smallint', nullable: true })
  earliestYearOfStudy!: number | null;

  @Column({ name: 'earliest_term_number', type: 'smallint', nullable: true })
  earliestTermNumber!: number | null;

  @Column({ name: 'accumulated_credits_min', type: 'integer', nullable: true })
  accumulatedCreditsMin!: number | null;

  @Column({ name: 'credits_min_from_year', type: 'smallint', nullable: true })
  creditsMinFromYear!: number | null;

  @Column({ name: 'credits_min_from_term_number', type: 'smallint', nullable: true })
  creditsMinFromTermNumber!: number | null;

  @Column({ name: 'is_internship', type: 'boolean', default: false })
  isInternship!: boolean;

  @Column({ name: 'directly_after_course_code', type: 'varchar', length: 20, nullable: true })
  directlyAfterCourseCode!: string | null;

  @ManyToOne(() => Curriculum, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'curriculum_id', foreignKeyConstraintName: 'course_registration_rules_curriculum_id_fkey' })
  curriculum!: Curriculum;

  @ManyToOne(() => Course, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'course_code', foreignKeyConstraintName: 'course_registration_rules_course_code_fkey' })
  course!: Course;

  @ManyToOne(() => Course, { onDelete: 'RESTRICT', nullable: true })
  @JoinColumn({ name: 'directly_after_course_code', foreignKeyConstraintName: 'course_registration_rules_directly_after_course_code_fkey' })
  directlyAfterCourse!: Course | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;
}
