import { applyDecorators } from '@nestjs/common';
import { ApiProperty, OmitType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayUnique, IsArray, IsInt, IsObject, Matches, Max, Min, ValidateIf, ValidateNested } from 'class-validator';
import { MAX_INTEGER } from '../common/column-limits.js';
import { COURSE_CODE_PATTERN } from '../common/course-code.js';
import { TermDto } from '../terms/term.dto.js';
import { MAX_BOARD_PLACEMENTS } from './plan-board.js';
import { PlanIssuesDto } from './plan-issues.dto.js';
import { PlanPlacementDto } from './plans.dto.js';

export const PLACEMENT_REASON_CODES = ['in_progress', 'compulsory', 'chosen_elective', 'group_elective', 'group_slot'] as const;
export const LEFT_OUT_REASON_CODES = ['internship_rule_not_decided', 'specialization_not_modelled', 'summer_terms_not_planned', 'program_not_supported'] as const;
export const PLAN_REASON_CODES = [...PLACEMENT_REASON_CODES, ...LEFT_OUT_REASON_CODES] as const;
export type PlacementReasonCode = (typeof PLACEMENT_REASON_CODES)[number];
export type LeftOutReasonCode = (typeof LEFT_OUT_REASON_CODES)[number];

const REASON_DESCRIPTION =
  'Why the planner did what it did, a code the UI words. Placed: `in_progress` (a course in progress stays in its term and is assumed passed), `compulsory` (every student of the cohort must pass it, placed even when on coursesToAvoid), `chosen_elective` (on coursesToTake), `group_elective` (picked to cover a requirement group the rule engine reports short), `group_slot` (credits held for a requirement group with no course left to pick). Left out: `internship_rule_not_decided` (the curriculum states no internship rule yet), `specialization_not_modelled` (specializations are not in the curriculum data), `summer_terms_not_planned` (main terms missed the target and summer terms are not planned yet), `program_not_supported` (the planner covers APCS only).';

const COURSE_LIST_DESCRIPTION = `Catalog course codes, each once, at most ${MAX_BOARD_PLACEMENTS}.`;

const CourseCodes = (field: string) =>
  applyDecorators(
    ApiProperty({ type: [String], maxItems: MAX_BOARD_PLACEMENTS, example: ['CSC10001'], description: COURSE_LIST_DESCRIPTION }),
    IsArray(),
    ArrayMaxSize(MAX_BOARD_PLACEMENTS),
    ArrayUnique(),
    Matches(COURSE_CODE_PATTERN, { each: true, message: `${field} must hold course codes of 2–20 capital letters or digits` }),
  );

export class GeneratePlanDto {
  @ApiProperty({ type: TermDto, nullable: true, description: 'Target graduation term; null: as early as the rules allow. A target the plan cannot meet still gives a plan, and its issues say why.' })
  @ValidateIf((dto: GeneratePlanDto) => dto.targetGraduationTerm !== null)
  @IsObject({ message: 'targetGraduationTerm must be a term or null' })
  @ValidateNested()
  @Type(() => TermDto)
  targetGraduationTerm!: TermDto | null;

  @ApiProperty({ type: 'integer', nullable: true, minimum: 1, maximum: MAX_INTEGER, example: 18, description: "Credits per term the student wants; null: the rule engine's credit cap. The planner never places more than the cap (ADR 0012)." })
  @ValidateIf((dto: GeneratePlanDto) => dto.creditsPerTerm !== null)
  @IsInt()
  @Min(1)
  @Max(MAX_INTEGER)
  creditsPerTerm!: number | null;

  @CourseCodes('coursesToTake')
  coursesToTake!: string[];

  @CourseCodes('coursesToAvoid')
  coursesToAvoid!: string[];
}

export class GeneratedPlacementDto extends PlanPlacementDto {
  @ApiProperty({ enum: PLACEMENT_REASON_CODES, description: `${REASON_DESCRIPTION} Leave this field out when saving the board.` })
  reason!: PlacementReasonCode;
}

class GeneratedPlanTermDto {
  @ApiProperty({ type: TermDto })
  term!: TermDto;

  @ApiProperty({ type: [GeneratedPlacementDto], description: 'In order. A term with nothing placed is left out.' })
  placements!: GeneratedPlacementDto[];
}

class LeftOutDto {
  @ApiProperty({ enum: LEFT_OUT_REASON_CODES, description: REASON_DESCRIPTION })
  reason!: LeftOutReasonCode;

  @ApiProperty({ type: String, nullable: true, example: null, description: 'The course left out; null when the reason concerns no single course.' })
  courseCode!: string | null;

  @ApiProperty({ type: String, format: 'uuid', nullable: true, description: 'The requirement group left unfilled; null when the reason concerns no single group.' })
  requirementGroupId!: string | null;
}

class GeneratedPlanIssuesDto extends OmitType(PlanIssuesDto, ['planId'] as const) {}

export class GeneratedPlanDto {
  @ApiProperty({ example: 'APCS', description: "The student's program; send it back with cohortYear and the terms to POST /plans to save the plan." })
  programCode!: string;

  @ApiProperty({ example: 2024 })
  cohortYear!: number;

  @ApiProperty({ type: [GeneratedPlanTermDto], description: 'From the current term to graduation, oldest first. Nothing is saved.' })
  terms!: GeneratedPlanTermDto[];

  @ApiProperty({ type: GeneratedPlanIssuesDto, description: "The rule engine's check of the whole plan, as GET /plans/{id}/issues reports a saved one." })
  issues!: GeneratedPlanIssuesDto;

  @ApiProperty({ type: [LeftOutDto], description: 'What the planner did not plan, each with its reason. [] when nothing is left out.' })
  leftOut!: LeftOutDto[];
}
