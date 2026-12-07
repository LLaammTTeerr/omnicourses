import { applyDecorators } from '@nestjs/common';
import { ApiProperty, OmitType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayUnique, IsArray, IsInt, IsObject, Matches, Max, Min, ValidateBy, ValidateIf, ValidateNested } from 'class-validator';
import { MAX_INTEGER } from '../common/column-limits.js';
import { COURSE_CODE_PATTERN } from '../common/course-code.js';
import { YEARS_AHEAD } from '../onboarding/onboarding-options.js';
import { TermDto } from '../terms/term.dto.js';
import { MAX_BOARD_PLACEMENTS } from './plan-board.js';
import { PlanIssuesDto } from './plan-issues.dto.js';
import { PlanPlacementDto } from './plans.dto.js';

export const PLACEMENT_REASON_CODES = ['in_progress', 'compulsory', 'chosen_elective', 'group_elective', 'group_slot'] as const;
export const LEFT_OUT_REASON_CODES = ['internship_rule_not_decided', 'not_in_curriculum'] as const;
export type PlacementReasonCode = (typeof PLACEMENT_REASON_CODES)[number];
export type LeftOutReasonCode = (typeof LEFT_OUT_REASON_CODES)[number];

const REASON_DESCRIPTION =
  'Why the planner did what it did, a code the UI words. Placed: `in_progress` (a course in progress stays in its term and is assumed passed), `compulsory` (every student of the cohort must pass it, placed even when on coursesToAvoid), `chosen_elective` (on coursesToTake), `group_elective` (picked to cover a requirement group the rule engine reports short), `group_slot` (credits held for a requirement group with no course left to pick). Left out: `internship_rule_not_decided` (the curriculum states no internship rule yet), `not_in_curriculum` (a course on coursesToTake that the rule engine counts toward no requirement group of the student’s curriculum).';

const COURSE_LIST_DESCRIPTION = `Catalog course codes, each once, at most ${MAX_BOARD_PLACEMENTS}. Once the planner ships, a code the catalog does not have is refused with 400 \`unknown_course\`, as for PUT /plans/{id}/placements.`;

const NOT_IN_COURSES_TO_TAKE = 'notInCoursesToTake';

const CourseCodes = (field: string, extraRule = '') =>
  applyDecorators(
    ApiProperty({ type: [String], maxItems: MAX_BOARD_PLACEMENTS, example: ['CSC10001'], description: `${COURSE_LIST_DESCRIPTION}${extraRule}` }),
    IsArray(),
    ArrayMaxSize(MAX_BOARD_PLACEMENTS),
    ArrayUnique(),
    Matches(COURSE_CODE_PATTERN, { each: true, message: `${field} must hold course codes of 2–20 capital letters or digits` }),
  );

export class GeneratePlanDto {
  @ApiProperty({
    type: TermDto,
    nullable: true,
    description: `Target graduation term, from the current term up to ${YEARS_AHEAD} academic years ahead, as onboarding takes it; null: as early as the rules allow. A term outside that range is refused with 400 \`validation_failed\` (rule \`inGoalTermWindow\`), even one onboarding kept once it had passed. A target the plan cannot meet still gives a plan.`,
  })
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

  @CourseCodes('coursesToAvoid', ` No code may also be on coursesToTake: that is refused with 400 \`validation_failed\` (rule \`${NOT_IN_COURSES_TO_TAKE}\`).`)
  @ValidateBy({
    name: NOT_IN_COURSES_TO_TAKE,
    validator: {
      validate: (avoid: unknown, args) => {
        const take: unknown = (args?.object as GeneratePlanDto).coursesToTake;
        return !Array.isArray(avoid) || !Array.isArray(take) || !avoid.some((code) => take.includes(code));
      },
      defaultMessage: () => 'coursesToAvoid must not hold a course that is also on coursesToTake',
    },
  })
  coursesToAvoid!: string[];
}

class ReasonParametersDto {
  @ApiProperty({ type: String, nullable: true, example: 'CSC10002', description: 'A course the reason names, as the prerequisite passed the term before; null when it names none.' })
  courseCode!: string | null;

  @ApiProperty({ type: TermDto, nullable: true, description: 'A term the reason names; null when it names none.' })
  term!: TermDto | null;

  @ApiProperty({ type: String, format: 'uuid', nullable: true, description: 'A requirement group the reason names, as the group a `group_elective` covers; null when it names none.' })
  requirementGroupId!: string | null;
}

class PlacementReasonDto extends ReasonParametersDto {
  @ApiProperty({ enum: PLACEMENT_REASON_CODES, description: REASON_DESCRIPTION })
  code!: PlacementReasonCode;
}

class LeftOutReasonDto extends ReasonParametersDto {
  @ApiProperty({ enum: LEFT_OUT_REASON_CODES, description: REASON_DESCRIPTION })
  code!: LeftOutReasonCode;
}

export class GeneratedPlacementDto extends PlanPlacementDto {
  @ApiProperty({ type: PlacementReasonDto, description: 'Why the course or slot is here: a code with its parameters, which the screen words (ADR 0006). Leave this field out when saving the board.' })
  reason!: PlacementReasonDto;
}

class GeneratedPlanTermDto {
  @ApiProperty({ type: TermDto })
  term!: TermDto;

  @ApiProperty({ type: [GeneratedPlacementDto], description: 'In order. A term with nothing placed is left out.' })
  placements!: GeneratedPlacementDto[];
}

class LeftOutDto {
  @ApiProperty({ type: LeftOutReasonDto, description: 'Why it is left out: a code with its parameters, which the screen words (ADR 0006).' })
  reason!: LeftOutReasonDto;

  @ApiProperty({ type: String, nullable: true, example: null, description: 'The course left out; null when the reason concerns no single course.' })
  courseCode!: string | null;

  @ApiProperty({ type: String, format: 'uuid', nullable: true, description: 'The requirement group left unfilled; null when the reason concerns no single group.' })
  requirementGroupId!: string | null;
}

class GeneratedPlanIssuesDto extends OmitType(PlanIssuesDto, ['planId'] as const) {}

export class GeneratedPlanDto {
  @ApiProperty({ example: 'APCS', description: "The student's program. To save the plan, POST /plans with a name, programCode, cohortYear and the terms with `reason` taken off each placement." })
  programCode!: string;

  @ApiProperty({ type: 'integer', example: 2024 })
  cohortYear!: number;

  @ApiProperty({ type: [GeneratedPlanTermDto], description: 'Oldest first: the current term with only its courses in progress, then the plan from the next term to graduation (ADR 0006). Nothing is saved.' })
  terms!: GeneratedPlanTermDto[];

  @ApiProperty({ type: GeneratedPlanIssuesDto, description: "The rule engine's check of the whole plan, as GET /plans/{id}/issues reports a saved one." })
  check!: GeneratedPlanIssuesDto;

  @ApiProperty({ type: [LeftOutDto], description: 'What the planner did not plan, each with its reason. [] when nothing is left out.' })
  leftOut!: LeftOutDto[];
}
