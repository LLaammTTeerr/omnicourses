import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsInt, Max, Min, ValidateIf } from 'class-validator';
import { REQUIREMENT_GROUP_KINDS, type RequirementGroupKind, TRAINING_TYPES, type TrainingType } from '../curriculum/curriculum-rules.js';
import {
  AUDIT_UNAVAILABLE_CODES,
  AUDIT_WARNING_CODES,
  CONDITION_STATUSES,
  COURSE_STATUSES,
  GRADUATION_CONDITION_KINDS,
  GRADUATION_STATUSES,
  REGISTRATION_CREDIT_STATUSES,
  type GraduationVerdict,
  type AuditWarning,
  type AuditWarningCode,
  type CombinedMinimumCoverage,
  type ConditionStatus,
  type CourseCoverage,
  type CourseRegistrationStatus,
  type CourseStatus,
  type CreditSummary,
  type DegreeAudit,
  type GpaSummary,
  type GraduationCondition,
  type GraduationConditionKind,
  type GraduationStatus,
  type GroupCoverage,
  type GroupOptionCoverage,
  type RegistrationCreditStatus,
  type TermAttempt,
  type TermCombinedMinimumCoverage,
  type TermCourseCoverage,
  type TermGroupCoverage,
  type TermSummary,
  type UnmatchedCourse,
} from '../rules/types.js';
import { CAP_RULES, TERM_KINDS, type CapRule, type CapViolation, type TermKind } from '../rules/credit-caps.js';
import { CLASSIFICATIONS, type Classification, YEAR_LEVELS } from '../rules/grades.js';
import { TermDto } from '../terms/term.dto.js';
import { CreditCapsDto } from '../plans/plan-issues.dto.js';
import { MAX_ACADEMIC_YEAR, MIN_ACADEMIC_YEAR, TERM_NUMBERS, type TermNumber } from '../terms/term.js';
import { TRANSCRIPT_RESULTS, type TranscriptResult } from '../transcript/transcript-entry.js';

const asOfSent = (query: AuditQueryDto) => query.asOfYear !== undefined || query.asOfNumber !== undefined;

export class AuditQueryDto {
  @ApiProperty({
    required: false,
    type: 'integer',
    example: 2025,
    description: 'With asOfNumber: the audit as it stood at the end of this term (UC-03 A2), from the transcript rows up to that term. ADR 0009: 2025 is 2025–2026. Send both or neither.',
  })
  @ValidateIf(asOfSent)
  @Type(() => Number)
  @IsInt()
  @Min(MIN_ACADEMIC_YEAR)
  @Max(MAX_ACADEMIC_YEAR)
  asOfYear?: number;

  @ApiProperty({ required: false, type: Number, enum: TERM_NUMBERS, example: 1, description: 'With asOfYear: the term of that academic year, 1, 2 or 3' })
  @ValidateIf(asOfSent)
  @Type(() => Number)
  @IsIn(TERM_NUMBERS)
  asOfNumber?: TermNumber;
}

class CourseCoverageDto implements CourseCoverage {
  @ApiProperty({ example: 'CS160' })
  code!: string;

  @ApiProperty({ example: 'Nhập môn Tin học' })
  nameVi!: string;

  @ApiProperty({ type: String, nullable: true })
  nameEn!: string | null;

  @ApiProperty({ example: 4, description: 'Catalog credits' })
  credits!: number;

  @ApiProperty({ description: 'false: required, but outside the cohort total (GDTC, GDQP-AN)' })
  countsTowardTotal!: boolean;

  @ApiProperty({ description: 'false: left out of the GPA (QĐ 1175/QĐ-KHTN Điều 15.1.c)' })
  countsTowardGpa!: boolean;

  @ApiProperty({
    enum: COURSE_STATUSES,
    description:
      'counted_in_other_group: the course is passed and counts in another group (a course counts once, ADR 0013). A failed or in-progress course keeps its own status in every group that lists it.',
  })
  status!: CourseStatus;

  @ApiProperty({ enum: TRANSCRIPT_RESULTS, nullable: true, description: 'The official attempt: the last completed one (Điều 14)' })
  result!: TranscriptResult | null;

  @ApiProperty({ type: Number, nullable: true, example: 8.5 })
  grade!: number | null;

  @ApiProperty({ type: String, format: 'uuid', nullable: true, description: 'The group a passed or in-progress course counts its credits in, when that is another group' })
  countedInGroupId!: string | null;
}

export class GroupOptionCoverageDto implements GroupOptionCoverage {
  @ApiProperty({ type: [String], example: ['CS469', 'CS470'], description: 'The courses of the option, by code' })
  courseCodes!: string[];

  @ApiProperty({ description: 'Every course of the option is passed' })
  passed!: boolean;

  @ApiProperty({ description: 'A course of the option is passed or in progress' })
  started!: boolean;
}

class GroupCoverageDto implements GroupCoverage {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'Toán học' })
  name!: string;

  @ApiProperty({ type: String, nullable: true, example: 'Mathematics', description: 'The English name; null when none is recorded, so the UI shows name' })
  nameEn!: string | null;

  @ApiProperty({ enum: REQUIREMENT_GROUP_KINDS })
  kind!: RequirementGroupKind;

  @ApiProperty({ type: Number, nullable: true, description: 'null: the group has no minimum of its own (see combinedMinimums)' })
  requiredCredits!: number | null;

  @ApiProperty({ description: 'Passed credits counted here toward the cohort total' })
  passedCredits!: number;

  @ApiProperty()
  inProgressCredits!: number;

  @ApiProperty({ description: "Credits another group's excess brings here" })
  overflowInCredits!: number;

  @ApiProperty({ description: 'Passed credits beyond requiredCredits, counted toward overflowToGroupId' })
  overflowOutCredits!: number;

  @ApiProperty({ type: String, format: 'uuid', nullable: true })
  overflowToGroupId!: string | null;

  @ApiProperty({ type: Number, nullable: true, description: 'requiredCredits − passed − overflowIn − inProgress, at least 0; 0 once met' })
  remainingCredits!: number | null;

  @ApiProperty({
    description:
      'Compulsory: every course passed. Elective: passed + overflowIn ≥ requiredCredits (true without one) and, for a group with options, every course of one option passed.',
  })
  met!: boolean;

  @ApiProperty({
    type: [GroupOptionCoverageDto],
    description:
      'The ways the curriculum lets a student complete the group, as for the APCS graduation knowledge: CS468, or CS469 + CS470 (ADR 0022). [] for a group without options. ' +
      'A passed course of an option counts toward passedCredits, the credit totals and the averages only once every course of one option holding it is passed. ' +
      'While the rest of that option is in progress, it counts as inProgressCredits instead (CS469 while CS470 runs); otherwise it counts nowhere (CS469 without CS470). ' +
      'When two options are passed, all their credits count.',
  })
  options!: GroupOptionCoverageDto[];

  @ApiProperty({ type: [CourseCoverageDto], description: 'Every course of the group, by code' })
  courses!: CourseCoverageDto[];
}

class CombinedMinimumCoverageDto implements CombinedMinimumCoverage {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'Kiến thức tự chọn' })
  name!: string;

  @ApiProperty({ example: 43 })
  creditsMin!: number;

  @ApiProperty({ type: String, nullable: true })
  officialNotes!: string | null;

  @ApiProperty({ type: [String], description: 'Ids of the requirement groups it adds up' })
  groupIds!: string[];

  @ApiProperty({ description: 'Passed credits of the groups together, overflow from outside them included' })
  credits!: number;

  @ApiProperty()
  inProgressCredits!: number;

  @ApiProperty()
  remainingCredits!: number;

  @ApiProperty()
  met!: boolean;
}

class UnmatchedCourseDto implements UnmatchedCourse {
  @ApiProperty({ example: 'ZZ101' })
  code!: string;

  @ApiProperty()
  name!: string;

  @ApiProperty()
  credits!: number;

  @ApiProperty({ enum: TRANSCRIPT_RESULTS, nullable: true })
  result!: TranscriptResult | null;

  @ApiProperty({ type: Number, nullable: true })
  grade!: number | null;

  @ApiProperty()
  passed!: boolean;

  @ApiProperty()
  inProgress!: boolean;
}

class CreditSummaryDto implements CreditSummary {
  @ApiProperty({ description: 'Credits of every passed course of the curriculum, GDTC and GDQP-AN included (Điều 11.4)' })
  accumulated!: number;

  @ApiProperty({ description: 'Passed credits toward the cohort total' })
  towardTotal!: number;

  @ApiProperty()
  inProgressTowardTotal!: number;

  @ApiProperty({ type: Number, nullable: true, example: 163 })
  totalRequired!: number | null;

  @ApiProperty({ type: Number, nullable: true })
  remaining!: number | null;

  @ApiProperty({ enum: YEAR_LEVELS, description: 'Year of study from the accumulated credits (Điều 15.3)' })
  yearLevel!: (typeof YEAR_LEVELS)[number];
}

class GpaSummaryDto implements GpaSummary {
  @ApiProperty({ type: Number, nullable: true, description: 'Điểm trung bình (Điều 15.1.a): every course studied, by its official grade, 10-point scale' })
  average!: number | null;

  @ApiProperty({ type: Number, nullable: true, description: 'Điểm trung bình tích lũy (Điều 15.1.b): passed courses only, 10-point scale' })
  accumulatedAverage!: number | null;

  @ApiProperty({ type: Number, nullable: true, description: 'accumulatedAverage on the 4-point scale; reference only (Điều 11.2)' })
  accumulatedAverageFourPoint!: number | null;

  @ApiProperty({ enum: CLASSIFICATIONS, nullable: true, description: 'Điều 15.2.b, from accumulatedAverage' })
  classification!: Classification | null;

  @ApiProperty()
  gradedCredits!: number;
}

class CapViolationDto implements CapViolation {
  @ApiProperty({ enum: CAP_RULES })
  rule!: CapRule;

  @ApiProperty()
  credits!: number;

  @ApiProperty()
  limit!: number;

  @ApiProperty({ example: 'QĐ 1175/QĐ-KHTN Điều 7.2' })
  citation!: string;

  @ApiProperty({ description: 'What the school requires for this load; a violation never blocks. below_minimum: a warning that registering below the minimum needs written approval from the school. above_maximum: the petition route.' })
  petition!: string;
}

class TermAttemptDto implements TermAttempt {
  @ApiProperty({ example: 'CS160' })
  code!: string;

  @ApiProperty({ description: 'As the transcript names it' })
  name!: string;

  @ApiProperty({ description: 'As the transcript gives them; they add up to the term credits' })
  credits!: number;

  @ApiProperty({ enum: TRANSCRIPT_RESULTS })
  result!: TranscriptResult;

  @ApiProperty({ type: Number, nullable: true, example: 8.5 })
  grade!: number | null;

  @ApiProperty({ description: 'This sitting passed: a grade of 5.0 or more, exempt or pass (Điều 11.4, 13)' })
  passed!: boolean;

  @ApiProperty({ description: 'The sitting has no result yet' })
  inProgress!: boolean;

  @ApiProperty({ type: String, format: 'uuid', nullable: true, description: 'The requirement group the course counts in; null when no group lists it' })
  requirementGroupId!: string | null;
}

class TermCourseCoverageDto implements TermCourseCoverage {
  @ApiProperty({ example: 'CS160' })
  code!: string;

  @ApiProperty({ example: 4, description: 'Catalog credits' })
  credits!: number;

  @ApiProperty({ enum: COURSE_STATUSES, description: 'CourseCoverage.status as it stood at the end of the term' })
  status!: CourseStatus;

  @ApiProperty({ type: Number, nullable: true, example: 8.5, description: 'CourseCoverage.grade as it stood at the end of the term' })
  grade!: number | null;
}

class TermGroupCoverageDto implements TermGroupCoverage {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty()
  passedCredits!: number;

  @ApiProperty()
  inProgressCredits!: number;

  @ApiProperty()
  overflowInCredits!: number;

  @ApiProperty({ type: Number, nullable: true })
  remainingCredits!: number | null;

  @ApiProperty({ type: [TermCourseCoverageDto], description: 'Every course of the group, by code' })
  courses!: TermCourseCoverageDto[];
}

class TermCombinedMinimumCoverageDto implements TermCombinedMinimumCoverage {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty()
  credits!: number;

  @ApiProperty()
  inProgressCredits!: number;

  @ApiProperty()
  remainingCredits!: number;
}

class TermSummaryDto implements TermSummary {
  @ApiProperty({ type: TermDto })
  term!: TermDto;

  @ApiProperty({ enum: TERM_KINDS, nullable: true, description: 'null when the training type is not recorded' })
  kind!: TermKind | null;

  @ApiProperty({ description: 'Every course of the term, retakes and exempt courses included' })
  credits!: number;

  @ApiProperty({ description: 'Every course of the term but a course whose every row in that term is exempt, each at the credits of the row the term keeps: the load the caps are checked against (Điều 7.1.b; decision R2)' })
  loadCredits!: number;

  @ApiProperty({ description: 'Passed credits of this term, counted as credits.accumulated is: curriculum courses only, each at the smaller of its transcript and curriculum credits' })
  passedCredits!: number;

  @ApiProperty({ type: Number, nullable: true, description: 'Term average, every graded attempt (Điều 15.1.a)' })
  average!: number | null;

  @ApiProperty({ type: Number, nullable: true, description: 'Term average of passed attempts (Điều 15.1.b)' })
  accumulatedAverage!: number | null;

  @ApiProperty({ type: Number, nullable: true, description: 'Điểm trung bình tích lũy from the start to the end of this term' })
  cumulativeAccumulatedAverage!: number | null;

  @ApiProperty({
    type: Number,
    nullable: true,
    example: 0.12,
    description: "cumulativeAccumulatedAverage minus the previous term's, in points of the 10-point scale; null for the first term or when either is null",
  })
  cumulativeAccumulatedAverageChange!: number | null;

  @ApiProperty({ description: 'CreditSummary.accumulated as it stood at the end of this term' })
  cumulativeAccumulatedCredits!: number;

  @ApiProperty({ description: 'CreditSummary.towardTotal as it stood at the end of this term' })
  cumulativeTowardTotal!: number;

  @ApiProperty({ enum: YEAR_LEVELS, description: 'CreditSummary.yearLevel as it stood at the end of this term (Điều 15.3)' })
  cumulativeYearLevel!: (typeof YEAR_LEVELS)[number];

  @ApiProperty({
    enum: CLASSIFICATIONS,
    nullable: true,
    description: 'Điều 15.2.b, from cumulativeAccumulatedAverage: the classification as it stood at the end of this term. A term is never classified by its own average (Project Lead, 27 November 2026)',
  })
  cumulativeClassification!: Classification | null;

  @ApiProperty({ type: Number, nullable: true, description: 'CreditSummary.remaining as it stood at the end of this term' })
  cumulativeRemaining!: number | null;

  @ApiProperty({ type: [TermGroupCoverageDto], description: 'DegreeAudit.groups as they stood at the end of this term, the figures the dashboard draws, in the same order' })
  cumulativeGroups!: TermGroupCoverageDto[];

  @ApiProperty({ type: [TermCombinedMinimumCoverageDto], description: 'DegreeAudit.combinedMinimums as they stood at the end of this term, in the same order' })
  cumulativeCombinedMinimums!: TermCombinedMinimumCoverageDto[];

  @ApiProperty({ type: [String] })
  failedCourseCodes!: string[];

  @ApiProperty({ type: [String] })
  inProgressCourseCodes!: string[];

  @ApiProperty({ type: CreditCapsDto, nullable: true })
  caps!: CreditCapsDto | null;

  @ApiProperty({ type: [CapViolationDto] })
  capViolations!: CapViolationDto[];

  @ApiProperty({ type: [TermAttemptDto], description: 'One row for each course of the term, failed and retaken courses included, by course code; of several attempts in one term, the one that counts' })
  attempts!: TermAttemptDto[];
}

class GraduationConditionDto implements GraduationCondition {
  @ApiProperty({ example: 'total_credits' })
  id!: string;

  @ApiProperty({ enum: GRADUATION_CONDITION_KINDS, description: 'What the condition is about; a client reads this, never the id' })
  kind!: GraduationConditionKind;

  @ApiProperty({ type: String, format: 'uuid', nullable: true, description: 'The requirement group (requirement_group) or combined minimum (combined_minimum) the condition is about; null for the other kinds' })
  subjectId!: string | null;

  @ApiProperty()
  description!: string;

  @ApiProperty({ example: 'QĐ 1175/QĐ-KHTN Điều 17.3.b' })
  citation!: string;

  @ApiProperty({ enum: CONDITION_STATUSES })
  status!: ConditionStatus;
}

class GraduationStatusDto implements GraduationStatus {
  @ApiProperty({ enum: GRADUATION_STATUSES, description: 'done: every condition the data can check is met; the notChecked ones still need the school' })
  status!: GraduationVerdict;

  @ApiProperty({ type: [GraduationConditionDto] })
  met!: GraduationConditionDto[];

  @ApiProperty({ type: [GraduationConditionDto] })
  unmet!: GraduationConditionDto[];

  @ApiProperty({ type: [GraduationConditionDto], description: 'Never assumed met' })
  notChecked!: GraduationConditionDto[];
}

class AuditWarningDto implements AuditWarning {
  @ApiProperty({ enum: AUDIT_WARNING_CODES })
  code!: AuditWarningCode;

  @ApiProperty()
  courseCode!: string;

  @ApiProperty()
  message!: string;

  @ApiProperty({ type: [Number], nullable: true, description: 'credits_differ: the credits the transcript gives that differ from the curriculum; null for other codes' })
  transcriptCredits!: number[] | null;

  @ApiProperty({ type: Number, nullable: true, description: "credits_differ: the curriculum's credits; null for other codes" })
  curriculumCredits!: number | null;
}

class CourseRegistrationStatusDto implements CourseRegistrationStatus {
  @ApiProperty({ example: 'CS468' })
  courseCode!: string;

  @ApiProperty({ description: 'The internship course of the curriculum (at most one).' })
  isInternship!: boolean;

  @ApiProperty({ type: TermDto, nullable: true, description: 'The earliest term the course may be taken in, for this cohort (year Y of the cohort is the academic year cohortYear + Y − 1); null: no earliest term.' })
  earliestTerm!: TermDto | null;

  @ApiProperty({ type: String, nullable: true, example: 'CS469', description: 'The course this one is registered in the term right after; null: none.' })
  directlyAfterCourseCode!: string | null;

  @ApiProperty({ type: Number, nullable: true, example: 140, description: 'The accumulated credits needed to register the course; null: no minimum.' })
  creditMinimum!: number | null;

  @ApiProperty({ type: TermDto, nullable: true, description: 'The first registration term the minimum applies to; null: no minimum.' })
  creditMinimumFrom!: TermDto | null;

  @ApiProperty({
    type: Number,
    nullable: true,
    example: 132,
    description:
      'The credits that count toward the minimum in this audit: passed courses of the curriculum that count toward the total (credits.towardTotal), so not courses outside the curriculum, not those that count toward no total, and not CS469 before CS470 is passed; null: no minimum.',
  })
  credits!: number | null;

  @ApiProperty({ enum: REGISTRATION_CREDIT_STATUSES, nullable: true, description: 'credits against creditMinimum in this audit, not judged against a registration term; null: no minimum.' })
  creditStatus!: RegistrationCreditStatus | null;

  @ApiProperty({ example: 'Chương trình đào tạo: Kế hoạch giảng dạy' })
  citation!: string;
}

export class DegreeAuditDto implements DegreeAudit {
  @ApiProperty({ example: 'APCS' })
  programCode!: string;

  @ApiProperty({ enum: TRAINING_TYPES, nullable: true })
  trainingType!: TrainingType | null;

  @ApiProperty({ example: 2024 })
  cohortYear!: number;

  @ApiProperty({ example: 'APCS2024' })
  curriculumCode!: string;

  @ApiProperty({ type: TermDto, nullable: true, description: 'The term the audit stands at the end of (asOfYear, asOfNumber); null: today, the whole transcript' })
  asOfTerm!: TermDto | null;

  @ApiProperty({ type: CreditSummaryDto })
  credits!: CreditSummaryDto;

  @ApiProperty({ type: GpaSummaryDto })
  gpa!: GpaSummaryDto;

  @ApiProperty({ type: [TermSummaryDto], description: 'Oldest first' })
  terms!: TermSummaryDto[];

  @ApiProperty({ type: [GroupCoverageDto], description: 'By name' })
  groups!: GroupCoverageDto[];

  @ApiProperty({ type: [CombinedMinimumCoverageDto] })
  combinedMinimums!: CombinedMinimumCoverageDto[];

  @ApiProperty({ type: [UnmatchedCourseDto], description: 'Transcript courses no group lists; they count toward nothing' })
  unmatchedCourses!: UnmatchedCourseDto[];

  @ApiProperty({ type: GraduationStatusDto })
  graduation!: GraduationStatusDto;

  @ApiProperty({ type: [AuditWarningDto] })
  warnings!: AuditWarningDto[];

  @ApiProperty({
    type: [CourseRegistrationStatusDto],
    description: 'The registration rules of the curriculum, by course code: facts, not judged against today. A plan check reports a placement that breaks one.',
  })
  registration!: CourseRegistrationStatusDto[];
}

export class AuditUnavailableDto {
  @ApiProperty({ example: 409 })
  statusCode!: number;

  @ApiProperty({ enum: AUDIT_UNAVAILABLE_CODES })
  code!: (typeof AUDIT_UNAVAILABLE_CODES)[number];

  @ApiProperty()
  message!: string;
}
