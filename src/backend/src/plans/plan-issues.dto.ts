import { ApiProperty, PickType } from '@nestjs/swagger';
import { REQUIREMENT_GROUP_KINDS, type RequirementGroupKind, TRAINING_TYPES, type TrainingType } from '../curriculum/curriculum-rules.js';
import { type CreditCaps, TERM_KINDS, type TermKind } from '../rules/credit-caps.js';
import { TermDto } from '../terms/term.dto.js';
import {
  PLAN_ISSUE_CODES,
  PLAN_ISSUE_KINDS,
  PLAN_ISSUE_TABLE,
  type PlanCombinedMinimumCoverage,
  type PlanCoverage,
  type PlanGroupCoverage,
  type PlanIssue,
  type PlanIssueCode,
  type PlanIssueKind,
  type PlanIssuesReport,
  type PlanTermLoad,
  GRADUATION_STATUSES,
  type GraduationVerdict,
} from '../rules/types.js';

const LABEL_OF_KIND: Record<PlanIssueKind, string> = {
  violation: 'violations',
  flag: 'flags',
  unknown: 'the data is not recorded, so the rule is neither passed nor failed',
};

const codesExplained = (kind: PlanIssueKind): string =>
  PLAN_ISSUE_CODES.filter((code) => PLAN_ISSUE_TABLE[code].kind === kind)
    .map((code) => `${code} (${PLAN_ISSUE_TABLE[code].explanation})`)
    .join(', ');

const CODE_DESCRIPTION = PLAN_ISSUE_KINDS.map((kind) => `${codesExplained(kind)}: ${LABEL_OF_KIND[kind]}.`).join(' ');

class PlanIssueDto implements PlanIssue, Required<Omit<PlanIssue, 'missingOptions'>> {
  @ApiProperty({ enum: PLAN_ISSUE_CODES, description: CODE_DESCRIPTION })
  code!: PlanIssueCode;

  @ApiProperty({ enum: PLAN_ISSUE_KINDS, description: 'violation: breaks a rule. flag: allowed, worth a look. unknown: not recorded, not checked. None blocks saving the plan.' })
  kind!: PlanIssueKind;

  @ApiProperty({ type: TermDto, nullable: true, description: 'The term it is about; null for a coverage issue.' })
  term!: TermDto | null;

  @ApiProperty({ type: Number, nullable: true, description: "The placement's index in its term's placements; null for a term or coverage issue." })
  position!: number | null;

  @ApiProperty({ type: String, nullable: true, example: 'CS161' })
  courseCode!: string | null;

  @ApiProperty({ type: String, format: 'uuid', nullable: true, description: 'requirement_not_covered of a requirement group.' })
  requirementGroupId!: string | null;

  @ApiProperty({ type: String, format: 'uuid', nullable: true, description: 'requirement_not_covered of a combined minimum.' })
  combinedMinimumId!: string | null;

  @ApiProperty({ type: [String], description: 'prerequisite_not_met: the missing prerequisites. requirement_not_covered of a compulsory group: its courses neither passed nor placed.' })
  missingCourseCodes!: string[];

  @ApiProperty({ type: 'array', items: { type: 'array', items: { type: 'string' } }, required: false, description: 'requirement_not_covered of a group with options. Each inner array lists the courses still needed for one option.' })
  missingOptions?: string[][];

  @ApiProperty({ type: [Number], description: 'not_offered: the term numbers the course is taught in.' })
  offeredTermNumbers!: number[];

  @ApiProperty({ type: Number, nullable: true, description: 'Load, coverage and registration_credits_below_minimum issues: the credits counted.' })
  credits!: number | null;

  @ApiProperty({ type: Number, nullable: true, description: 'Load, coverage and registration_credits_below_minimum issues: the limit compared with.' })
  limit!: number | null;

  @ApiProperty({ type: TermDto, nullable: true, description: 'before_earliest_term: the earliest term of the course for the cohort. not_directly_after: the term right after afterCourseCode.' })
  requiredTerm!: TermDto | null;

  @ApiProperty({ type: String, nullable: true, example: 'CS469', description: 'not_directly_after: the course this one is registered right after.' })
  afterCourseCode!: string | null;

  @ApiProperty({ example: 'QĐ 1175/QĐ-KHTN Điều 3.1.c', description: 'Where the rule comes from.' })
  citation!: string;

  @ApiProperty({ description: 'An English sentence, for a screen that does not word the code itself.' })
  message!: string;
}

export class BlockingRuleDto extends PickType(PlanIssueDto, ['code', 'courseCode', 'missingCourseCodes', 'offeredTermNumbers', 'limit', 'requiredTerm', 'afterCourseCode', 'citation'] as const) {}

export class CreditCapsDto implements CreditCaps {
  @ApiProperty({ type: Number, nullable: true })
  min!: number | null;

  @ApiProperty()
  max!: number;
}

export class PlanTermLoadDto implements PlanTermLoad {
  @ApiProperty({ type: TermDto })
  term!: TermDto;

  @ApiProperty({ enum: TERM_KINDS, nullable: true, description: "null: the program's training type is not recorded." })
  kind!: TermKind | null;

  @ApiProperty({ example: 16, description: 'Courses at their catalog credits plus slots at theirs, except a course whose every transcript row in that term is exempt (Điều 7.1.b; decision R2); a term that also holds a non-exempt row of the course still counts it.' })
  credits!: number;

  @ApiProperty({ type: CreditCapsDto, nullable: true, description: 'Điều 7.2 for the training type, with the minimum of letter 1856/KHTN-ĐT for Tiên tiến and Chất lượng cao cohorts 2025 and earlier from term 1 of 2026–2027 (ADR 0012); null when it is not recorded.' })
  caps!: CreditCapsDto | null;
}

export class PlanGroupCoverageDto implements PlanGroupCoverage, Required<Omit<PlanGroupCoverage, 'missingOptions'>> {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'Toán học' })
  name!: string;

  @ApiProperty({ type: String, nullable: true, example: 'Mathematics', description: 'The English name; null when none is recorded, so the UI shows name' })
  nameEn!: string | null;

  @ApiProperty({ enum: REQUIREMENT_GROUP_KINDS })
  kind!: RequirementGroupKind;

  @ApiProperty({ type: Number, nullable: true, description: 'null: the group has no minimum of its own.' })
  requiredCredits!: number | null;

  @ApiProperty({ description: 'Credits passed, in progress or placed, toward the cohort total, overflow in included.' })
  credits!: number;

  @ApiProperty({ type: Number, nullable: true, description: 'The larger of the remaining credit minimum and the credits needed to complete the smallest unfinished option. Null when neither applies.' })
  remainingCredits!: number | null;

  @ApiProperty({ type: 'array', items: { type: 'array', items: { type: 'string' } }, required: false, description: 'Each inner array lists the courses still needed for one option. Omitted when an option is complete or the group has no options.' })
  missingOptions?: string[][];

  @ApiProperty()
  met!: boolean;
}

export class PlanCombinedMinimumCoverageDto implements Required<PlanCombinedMinimumCoverage> {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'Kiến thức tự chọn' })
  name!: string;

  @ApiProperty({ example: 43 })
  creditsMin!: number;

  @ApiProperty()
  credits!: number;

  @ApiProperty()
  remainingCredits!: number;

  @ApiProperty()
  met!: boolean;
}

class PlanCoverageDto implements Required<PlanCoverage> {
  @ApiProperty({ type: [PlanGroupCoverageDto], description: 'By name.' })
  groups!: PlanGroupCoverageDto[];

  @ApiProperty({ type: [PlanCombinedMinimumCoverageDto] })
  combinedMinimums!: PlanCombinedMinimumCoverageDto[];

  @ApiProperty({ type: Number, nullable: true, description: 'The cohort total; null when not recorded.' })
  totalRequired!: number | null;

  @ApiProperty({ description: 'Credits toward the cohort total with the plan completed.' })
  totalCredits!: number;

  @ApiProperty({ type: Number, nullable: true })
  totalRemaining!: number | null;

  @ApiProperty({ enum: GRADUATION_STATUSES, description: 'done: every requirement the data can check would be met; the school still checks the rest (Điều 17.3).' })
  graduation!: GraduationVerdict;
}

export class PlanIssuesDto implements PlanIssuesReport {
  @ApiProperty({ format: 'uuid' })
  planId!: string;

  @ApiProperty({ enum: TRAINING_TYPES, nullable: true, description: "The program's training type, which sets the caps (ADR 0012); null: not recorded." })
  trainingType!: TrainingType | null;

  @ApiProperty({ type: [PlanTermLoadDto], description: "The plan's terms, oldest first." })
  terms!: PlanTermLoadDto[];

  @ApiProperty({ type: [PlanIssueDto], description: 'By term, oldest first: load issues, then placements in order; coverage issues last. [] when nothing is found.' })
  issues!: PlanIssueDto[];

  @ApiProperty({ type: PlanCoverageDto, description: 'The curriculum as it would stand with every placement and every course in progress passed.' })
  coverage!: PlanCoverageDto;
}

class PlanDropReportDto {
  @ApiProperty({ type: TermDto })
  term!: TermDto;

  @ApiProperty({ type: PlanIssuesDto })
  issues!: PlanIssuesDto;
}

export class PlanDropReportsDto {
  @ApiProperty({ type: [PlanDropReportDto], description: 'One per target, in the order sent.' })
  reports!: PlanDropReportDto[];
}
