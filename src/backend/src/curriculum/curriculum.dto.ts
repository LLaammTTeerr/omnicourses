import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsBoolean, IsIn, IsInt, IsObject, IsString, Max, Min, ValidateIf, ValidateNested } from 'class-validator';
import { MAX_INTEGER, MAX_SMALLINT } from '../common/column-limits.js';
import { COURSE_CODE_PATTERN } from '../common/course-code.js';
import { StorableInteger } from '../common/field-validators.js';
import { TermDto } from '../terms/term.dto.js';
import { TERM_NUMBERS, type TermNumber } from '../terms/term.js';
import { type CourseRegistrationRule, type RegistrationCreditMinimum, REQUIREMENT_GROUP_KINDS, type RequirementGroupKind, type StudyTerm, TRAINING_TYPES, type TrainingType } from './curriculum-rules.js';

export class ProgramSummaryDto {
  @ApiProperty({ example: 'APCS' })
  code!: string;

  @ApiProperty({ example: 'Cử nhân ngành Khoa học máy tính - Chương trình Tiên tiến' })
  nameVi!: string;

  @ApiProperty({ type: String, nullable: true })
  nameEn!: string | null;

  @ApiProperty({ type: String, nullable: true, description: 'The faculty that owns the program' })
  faculty!: string | null;

  @ApiProperty({
    enum: TRAINING_TYPES,
    nullable: true,
    description:
      'Training type (QĐ 1175/QĐ-KHTN Điều 6.4, 7.2; ADR 0012): advanced = Tiên tiến, joint = Liên kết, high_quality = Chất lượng cao, standard = đại trà. It sets the terms and the credit caps. null: not recorded.',
  })
  trainingType!: TrainingType | null;
}

export class ProgramDto extends ProgramSummaryDto {
  @ApiProperty({ type: [Number], example: [2024, 2025], description: 'The cohorts that have a curriculum, oldest first' })
  cohortYears!: number[];

  @ApiProperty({ type: [Number], example: [2024, 2025], description: 'The cohorts offered to students: onboarding and a new plan accept only these. Oldest first.' })
  offeredCohortYears!: number[];
}

export class ProgramListDto {
  @ApiProperty({ type: [ProgramDto], description: 'Every program, by code' })
  programs!: ProgramDto[];
}

export class CourseDto {
  @ApiProperty({ example: 'CSC10001', pattern: COURSE_CODE_PATTERN.source })
  code!: string;

  @ApiProperty({ example: 'Nhập môn lập trình' })
  nameVi!: string;

  @ApiProperty({ type: String, nullable: true })
  nameEn!: string | null;

  @ApiProperty({ example: 4 })
  credits!: number;

  @ApiProperty({ type: Number, nullable: true, description: 'Theory periods ("LT"); null where the official table leaves the cell blank' })
  theoryPeriods!: number | null;

  @ApiProperty({ type: Number, nullable: true, description: 'Lab periods ("TH")' })
  labPeriods!: number | null;

  @ApiProperty({ type: Number, nullable: true, description: 'Exercise periods ("BT")' })
  exercisePeriods!: number | null;

  @ApiProperty({ type: Number, nullable: true, description: 'Project periods ("ĐT")' })
  projectPeriods!: number | null;
}

export class StudyTermDto implements StudyTerm {
  @ApiProperty({ type: 'integer', minimum: 1, maximum: MAX_SMALLINT, example: 4, description: 'Year of study in the cohort’s calendar: year Y of cohort C is the academic year C + Y − 1 (ADR 0022)' })
  @IsInt()
  @Min(1)
  @Max(MAX_SMALLINT)
  yearOfStudy!: number;

  @ApiProperty({ enum: TERM_NUMBERS, example: 2, description: 'Term of that year: 1, 2 or 3' })
  @IsIn(TERM_NUMBERS)
  number!: TermNumber;
}

export class RegistrationCreditMinimumDto implements RegistrationCreditMinimum {
  @ApiProperty({ type: 'integer', minimum: 1, maximum: MAX_INTEGER, example: 140, description: 'Accumulated credits a student needs to register the course' })
  @IsInt()
  @Min(1)
  @StorableInteger()
  credits!: number;

  @ApiProperty({ type: TermDto, description: 'The first term the minimum applies to; a registration before it is outside the rule' })
  @IsObject({ message: 'from must be a term' })
  @ValidateNested()
  @Type(() => TermDto)
  from!: TermDto;
}

export class RegistrationRuleDto implements CourseRegistrationRule {
  @ApiProperty({ type: StudyTermDto, nullable: true, description: 'The earliest term of study the course may be placed in (ADR 0022); null: none recorded' })
  @ValidateIf((rule: RegistrationRuleDto) => rule.earliest !== null)
  @IsObject({ message: 'earliest must be a term of study or null' })
  @ValidateNested()
  @Type(() => StudyTermDto)
  earliest!: StudyTermDto | null;

  @ApiProperty({ type: RegistrationCreditMinimumDto, nullable: true, description: 'The accumulated credits needed to register the course, from a given term on (ADR 0022); null: none recorded' })
  @ValidateIf((rule: RegistrationRuleDto) => rule.creditMinimum !== null)
  @IsObject({ message: 'creditMinimum must be a credit minimum or null' })
  @ValidateNested()
  @Type(() => RegistrationCreditMinimumDto)
  creditMinimum!: RegistrationCreditMinimumDto | null;

  @ApiProperty({ description: 'The course is the internship of the curriculum; a curriculum has one at most' })
  @IsBoolean()
  isInternship!: boolean;

  @ApiProperty({ type: String, nullable: true, example: 'CS469', description: 'The course of the curriculum this one is registered in the term right after (ADR 0022); null: none recorded' })
  @ValidateIf((rule: RegistrationRuleDto) => rule.directlyAfter !== null)
  @IsString({ message: 'directlyAfter must be a course code or null' })
  directlyAfter!: string | null;
}

export class CurriculumCourseDto extends CourseDto {
  @ApiProperty({
    type: [String],
    nullable: true,
    example: ['CSC10001'],
    description:
      'Codes of the courses that must all be passed first, in this curriculum. null: not recorded (unknown, not "none"). []: recorded as having no prerequisite.',
  })
  prerequisites!: string[] | null;

  @ApiProperty({
    type: [Number],
    nullable: true,
    example: [1, 3],
    description: 'Term numbers (1, 2, 3; ADR 0009, ADR 0012) the course is offered in, in this curriculum. null: not recorded. Never empty.',
  })
  offeringTerms!: number[] | null;

  @ApiProperty({ type: RegistrationRuleDto, nullable: true, description: 'When the course may be registered, in this curriculum, as a person recorded it (ADR 0022). null: no rule.' })
  registrationRule!: RegistrationRuleDto | null;
}

export class RequirementGroupDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'Toán học', description: 'The heading in the official curriculum' })
  name!: string;

  @ApiProperty({ type: String, nullable: true, example: 'Mathematics', description: 'The English name; null when none is recorded, so the UI shows name' })
  nameEn!: string | null;

  @ApiProperty({ enum: REQUIREMENT_GROUP_KINDS, description: 'compulsory: every course must be passed. elective: the student chooses courses up to creditsTotalMin.' })
  kind!: RequirementGroupKind;

  @ApiProperty({ type: Number, nullable: true, description: 'Credits of a compulsory group' })
  creditsTotal!: number | null;

  @ApiProperty({
    type: Number,
    nullable: true,
    description: 'Minimum credits of an elective group. null when the printed rule is not a minimum on this group alone; officialNotes then states it.',
  })
  creditsTotalMin!: number | null;

  @ApiProperty({ type: String, nullable: true, description: 'The printed rule text, for rules the columns cannot express' })
  officialNotes!: string | null;

  @ApiProperty({ type: String, nullable: true, description: 'officialNotes in English; null when none is recorded, so the UI shows officialNotes' })
  officialNotesEn!: string | null;

  @ApiProperty({
    type: 'array',
    items: { type: 'array', items: { type: 'string' } },
    example: [['CS468'], ['CS469', 'CS470']],
    description: 'The options of the group, in order: each the courses, by code, that together meet it (ADR 0022). []: the group has no options.',
  })
  options!: string[][];

  @ApiProperty({ type: [CurriculumCourseDto], description: 'The courses linked to the group, by code' })
  courses!: CurriculumCourseDto[];
}

export class CurriculumDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'APCS2024' })
  code!: string;

  @ApiProperty({ type: ProgramSummaryDto })
  program!: ProgramSummaryDto;

  @ApiProperty({ example: 2024, description: 'The year the cohort entered the program' })
  cohortYear!: number;

  @ApiProperty()
  nameVi!: string;

  @ApiProperty({ type: String, nullable: true })
  nameEn!: string | null;

  @ApiProperty({ type: String, nullable: true, example: 'en', description: 'Language of instruction' })
  language!: string | null;

  @ApiProperty({ type: Number, nullable: true, example: 163, description: 'Credits the cohort needs to graduate, as printed' })
  totalCreditsMin!: number | null;

  @ApiProperty({
    type: [RequirementGroupDto],
    description: 'Every requirement group, by name (the schema stores no printed order). A course may sit in several groups.',
  })
  requirementGroups!: RequirementGroupDto[];
}

class CourseMembershipDto {
  @ApiProperty({ example: 'APCS' })
  programCode!: string;

  @ApiProperty({ example: 2024 })
  cohortYear!: number;

  @ApiProperty({ example: 'APCS2024' })
  curriculumCode!: string;

  @ApiProperty({ format: 'uuid' })
  requirementGroupId!: string;

  @ApiProperty({ example: 'Toán học' })
  requirementGroupName!: string;

  @ApiProperty({ type: String, nullable: true, example: 'Mathematics', description: 'The English name; null when none is recorded, so the UI shows requirementGroupName' })
  requirementGroupNameEn!: string | null;

  @ApiProperty({ enum: REQUIREMENT_GROUP_KINDS })
  kind!: RequirementGroupKind;
}

export class CourseDetailDto extends CourseDto {
  @ApiProperty({ type: [CourseMembershipDto], description: 'By program code, cohort year, then group name' })
  memberships!: CourseMembershipDto[];
}
