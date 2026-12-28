import { applyDecorators } from '@nestjs/common';
import { ApiProperty, getSchemaPath, OmitType } from '@nestjs/swagger';
import { ArrayMaxSize, ArrayUnique, IsArray, IsInt, IsOptional, Matches, Max, Min, ValidateBy, ValidateIf } from 'class-validator';
import { MAX_INTEGER } from '../common/column-limits.js';
import { COURSE_CODE_PATTERN } from '../common/course-code.js';
import { NestedObject } from '../common/field-validators.js';
import { NO_INTERNSHIP, YEARS_AHEAD } from '../onboarding/onboarding-options.js';
import { TermDto } from '../terms/term.dto.js';
import type { BoardTerm } from '../rules/types.js';
import type { PlanningGoal, Reason, ReasonParameters } from './plan-generator.js';
import { MAX_BOARD_PLACEMENTS } from './plan-board.js';
import { BlockingRuleDto, PlanIssuesDto } from './plan-issues.dto.js';
import { PlanPlacementDto } from './plans.dto.js';

export const PLACEMENT_REASON_CODES = ['in_progress', 'compulsory', 'internship', 'chosen_elective', 'group_elective', 'avoided_but_needed', 'group_slot', 'prerequisite'] as const;
export const LEFT_OUT_REASON_CODES = ['internship_before_earliest_term', 'internship_term_not_allowed', 'internship_not_recorded', 'in_progress_in_earlier_term', 'not_in_curriculum', 'already_passed', 'already_in_progress', 'no_term_found'] as const;
export const GOAL_NOT_MET_CODES = ['credits_per_term_above_cap', 'credits_per_term_below_minimum', 'credits_per_term_underloads_term', 'target_not_reachable', 'graduation_not_reached'] as const;
export type PlacementReasonCode = (typeof PLACEMENT_REASON_CODES)[number];
export type LeftOutReasonCode = (typeof LEFT_OUT_REASON_CODES)[number];
export type GoalNotMetCode = (typeof GOAL_NOT_MET_CODES)[number];

export const MAX_BLOCKING_RULES = 3;

const REASON_DESCRIPTION =
  'Why the planner did what it did, a code the UI words. Placed: `in_progress` (a course in progress stays in its term and is assumed passed), `compulsory` (every student of the cohort must pass it, placed even when on coursesToAvoid), `internship` (the curriculum’s internship course, `courseCode`, placed in the goal’s internship term `term`, ADR 0022), `chosen_elective` (on coursesToTake), `group_elective` (picked because the rule engine reports a requirement group, combined minimum or the cohort total short, and smaller once the course is added; `requirementGroupId` is the group the course counts in), `avoided_but_needed` (on coursesToAvoid, placed only because no course off that list and in the curriculum closes the gap the rule engine reports; `requirementGroupId` as for `group_elective`), `group_slot` (credits held for a requirement group no course left closes), `prerequisite` (the rule engine lists it as a prerequisite of `courseCode`, so it is placed even when on coursesToAvoid). Left out: `internship_before_earliest_term` (the goal’s internship term is before the earliest term the rule engine allows the internship course `courseCode` for the cohort, `term`), `internship_term_not_allowed` (the goal’s internship term `term` is past, not planned or does not offer the internship course `courseCode`), `internship_not_recorded` (the curriculum records no internship course, so nothing is placed for the goal’s internship term `term`), `in_progress_in_earlier_term` (the transcript shows the course in progress in `term`, before the current term: it is assumed passed and kept off the plan, so the transcript needs updating), `not_in_curriculum` (a course on coursesToTake that the rule engine counts toward no requirement group of the student’s curriculum), `already_passed` (a course on coursesToTake, or the internship course asked for by internshipTerm, that the transcript shows passed), `already_in_progress` (the same, shown in progress), `no_term_found` (no term within the plan’s length where the rule engine allows it and its credits fit the load; an elective that no term of the plan offers is replaced by another course the engine counts).';

const COURSE_LIST_DESCRIPTION = `Catalog course codes, each once, at most ${MAX_BOARD_PLACEMENTS}. A code the catalog does not have is refused with 400 \`unknown_course\`, as for PUT /plans/{id}/placements.`;

const NOT_IN_COURSES_TO_TAKE = 'notInCoursesToTake';

const CourseCodes = (field: string, extraRule = '') =>
  applyDecorators(
    ApiProperty({ type: [String], maxItems: MAX_BOARD_PLACEMENTS, example: ['CSC10001'], description: `${COURSE_LIST_DESCRIPTION}${extraRule}` }),
    IsArray(),
    ArrayMaxSize(MAX_BOARD_PLACEMENTS),
    ArrayUnique(),
    Matches(COURSE_CODE_PATTERN, { each: true, message: `${field} must hold course codes of 2–20 capital letters or digits` }),
  );

export class GeneratePlanDto implements PlanningGoal {
  @ApiProperty({
    type: TermDto,
    nullable: true,
    description: `Target graduation term, from the current term up to ${YEARS_AHEAD} academic years ahead, as onboarding takes it; null: as early as the rules allow. A term outside that range is refused with 400 \`validation_failed\` (rule \`inGoalTermWindow\`), even one onboarding kept once it had passed. A target the plan cannot meet still gives a plan.`,
  })
  @ValidateIf((dto: GeneratePlanDto) => dto.targetGraduationTerm !== null)
  @NestedObject(() => TermDto, 'targetGraduationTerm must be a term or null')
  targetGraduationTerm!: TermDto | null;

  @ApiProperty({ type: 'integer', nullable: true, minimum: 1, maximum: MAX_INTEGER, example: 18, description: "Credits per term the student wants; null: the rule engine's credit cap. The planner never places more than the cap (ADR 0012)." })
  @ValidateIf((dto: GeneratePlanDto) => dto.creditsPerTerm !== null)
  @IsInt()
  @Min(1)
  @Max(MAX_INTEGER)
  creditsPerTerm!: number | null;

  @ApiProperty({
    oneOf: [{ $ref: getSchemaPath(TermDto) }, { type: 'string', enum: [NO_INTERNSHIP] }],
    nullable: true,
    required: false,
    description: `Internship term, in the same range as targetGraduationTerm (rule \`inGoalTermWindow\`); "${NO_INTERNSHIP}" when none is planned; null or left out when not set. A term places the curriculum’s internship course there when the rule engine allows it (else leftOut \`internship_before_earliest_term\`, \`internship_term_not_allowed\` or \`internship_not_recorded\`); "${NO_INTERNSHIP}" keeps it from being picked as an elective; null lets it be picked as any elective, never before its earliest term (ADR 0022).`,
  })
  @IsOptional()
  @ValidateIf((dto: GeneratePlanDto) => dto.internshipTerm !== NO_INTERNSHIP)
  @NestedObject(() => TermDto, `internshipTerm must be a term, "${NO_INTERNSHIP}" or null`)
  internshipTerm?: TermDto | typeof NO_INTERNSHIP | null;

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

class ReasonParametersDto implements ReasonParameters {
  @ApiProperty({ type: String, nullable: true, example: 'CSC10002', description: 'A course the reason names, as the prerequisite passed the term before; null when it names none.' })
  courseCode!: string | null;

  @ApiProperty({ type: TermDto, nullable: true, description: 'A term the reason names; null when it names none.' })
  term!: TermDto | null;

  @ApiProperty({ type: String, format: 'uuid', nullable: true, description: 'A requirement group the reason names, as the group a `group_elective` covers; null when it names none.' })
  requirementGroupId!: string | null;
}

export class PlacementReasonDto extends ReasonParametersDto implements Reason<PlacementReasonCode> {
  @ApiProperty({ enum: PLACEMENT_REASON_CODES, description: REASON_DESCRIPTION })
  code!: PlacementReasonCode;
}

export class LeftOutReasonDto extends ReasonParametersDto implements Reason<LeftOutReasonCode> {
  @ApiProperty({ enum: LEFT_OUT_REASON_CODES, description: REASON_DESCRIPTION })
  code!: LeftOutReasonCode;
}

export class GeneratedPlacementDto extends PlanPlacementDto {
  @ApiProperty({ type: PlacementReasonDto, description: 'Why the course or slot is here: a code with its parameters, which the screen words (ADR 0006). Leave this field out when saving the board.' })
  reason!: PlacementReasonDto;
}

export class GeneratedPlanTermDto implements BoardTerm {
  @ApiProperty({ type: TermDto })
  term!: TermDto;

  @ApiProperty({ type: [GeneratedPlacementDto], description: 'In order. A term with nothing placed is left out, and listed in `emptyTerms` when it is a main term inside the plan.' })
  placements!: GeneratedPlacementDto[];
}

export class LeftOutDto {
  @ApiProperty({ type: LeftOutReasonDto, description: 'Why it is left out: a code with its parameters, which the screen words (ADR 0006).' })
  reason!: LeftOutReasonDto;

  @ApiProperty({ type: String, nullable: true, example: null, description: 'The course left out; null when the reason concerns no single course.' })
  courseCode!: string | null;

  @ApiProperty({ type: String, format: 'uuid', nullable: true, description: 'The requirement group left unfilled; null when the reason concerns no single group.' })
  requirementGroupId!: string | null;
}

export class GoalNotMetDto {
  @ApiProperty({
    enum: GOAL_NOT_MET_CODES,
    description:
      'The part of the goal the plan does not meet, a code the UI words. `credits_per_term_above_cap`: creditsPerTerm is above the credit cap of `term` (`limit`, `citation`), so the plan keeps to the cap (UC-07 A4). `credits_per_term_below_minimum`: creditsPerTerm is below the minimum load of `term` (`limit`, `citation`); the plan keeps to creditsPerTerm, except that a course with more credits than that gets a term of its own (UC-07 A4). `credits_per_term_underloads_term`: creditsPerTerm meets the minimum load of `term` (`limit`, `citation`), but the courses the plan places there under that ceiling do not; `check.terms` holds the load. Only a term that the plan without creditsPerTerm does not leave under its minimum too is named, and never the last planned term, which takes what is left. `target_not_reachable`: the plan does not graduate by the target `term`; `limit` is the credits per term the plan keeps to and `courseCodes` are the courses placed after the target (UC-07 A5). The planner runs again to find out why: `suggestedCreditsPerTerm` when a higher creditsPerTerm meets the target, else `citation` when only a plan with no credit limit does, else `blockingRules` and `internshipTerm`. It fills terms in order and does not try every plan, so a target it misses is not proved impossible. `graduation_not_reached`: with the plan completed, the rule engine still reports a requirement not covered; `limit` is the most terms a plan holds (`citation`), and `courseCodes` are the courses no term took.',
  })
  code!: GoalNotMetCode;

  @ApiProperty({ type: TermDto, nullable: true, description: 'The term the code names: the first planned term whose cap is below the goal or whose minimum is above it, the first planned term creditsPerTerm leaves under its minimum, or the target; null for `graduation_not_reached`.' })
  term!: TermDto | null;

  @ApiProperty({ type: 'integer', nullable: true, example: 22, description: "The number the code names: the rule engine's cap or minimum for the credits-per-term codes, the load kept to for `target_not_reachable`, the most terms of a plan for `graduation_not_reached`." })
  limit!: number | null;

  @ApiProperty({ type: String, nullable: true, example: 'QĐ 1175/QĐ-KHTN Điều 7.2', description: 'The rule behind `limit`, as the rule engine cites it; null when `limit` comes from the goal itself. For `target_not_reachable`, the credit cap when that cap is what keeps the plan from the target, else null.' })
  citation!: string | null;

  @ApiProperty({ type: [String], description: 'For `target_not_reachable`, the courses placed after the target, oldest term first; for `graduation_not_reached`, the courses no term took; [] otherwise.' })
  courseCodes!: string[];

  @ApiProperty({ type: 'integer', nullable: true, example: 18, description: 'For `target_not_reachable`, the lowest creditsPerTerm above the goal, from the minimum load to the credit cap, with which this planner meets the target without `credits_per_term_underloads_term`; when each of them brings that, the lowest that meets the target. Null when none meets it, and for every other code.' })
  suggestedCreditsPerTerm!: number | null;

  @ApiProperty({
    type: [BlockingRuleDto],
    maxItems: MAX_BLOCKING_RULES,
    description: 'For `target_not_reachable`, the rules the rule engine reports for the courses that miss the target even with no credit limit, were they placed in the target term, the course planned last first. A course that only waits for another of them is left out, and so is an elective that another course can replace without a new rule in the way. [] when the load or the credit cap is the reason, when no rule is, and for every other code.',
  })
  blockingRules!: BlockingRuleDto[];

  @ApiProperty({ type: TermDto, nullable: true, description: 'For `target_not_reachable`, the internship term of the goal when it is after the target; null otherwise.' })
  internshipTerm!: TermDto | null;
}

class GeneratedPlanIssuesDto extends OmitType(PlanIssuesDto, ['planId'] as const) {}

export class GeneratedPlanDto {
  @ApiProperty({ example: 'APCS', description: "The student's program. To save the plan, POST /plans with a name, programCode, cohortYear and the terms with `reason` taken off each placement." })
  programCode!: string;

  @ApiProperty({ type: 'integer', example: 2024 })
  cohortYear!: number;

  @ApiProperty({ type: [GeneratedPlanTermDto], description: 'Oldest first: the current term with only its courses in progress, then the plan from the next term to graduation (ADR 0006). Nothing is saved.' })
  terms!: GeneratedPlanTermDto[];

  @ApiProperty({
    type: [TermDto],
    description:
      "Oldest first: the main terms, by the rule engine's calendar, from the first term the plan may use up to its last planned term, in which nothing is placed. They are not in `terms` and are not saved. `check` reports each one's load of 0 credits and any load issue, as `load_below_minimum` with its citation. A summer term and a term after the last planned term are never listed. [] when the plan leaves no main term empty.",
  })
  emptyTerms!: TermDto[];

  @ApiProperty({ type: GeneratedPlanIssuesDto, description: "The rule engine's check of the whole plan, as GET /plans/{id}/issues reports a saved one." })
  check!: GeneratedPlanIssuesDto;

  @ApiProperty({ type: [LeftOutDto], description: 'What the planner did not plan, each with its reason. [] when nothing is left out.' })
  leftOut!: LeftOutDto[];

  @ApiProperty({ type: TermDto, nullable: true, description: 'The last term of the plan when, with the plan completed, every requirement group, combined minimum and the cohort total are covered (UC-07 step 8); null when the check still reports `requirement_not_covered`.' })
  estimatedGraduationTerm!: TermDto | null;

  @ApiProperty({ type: [GoalNotMetDto], description: 'The parts of the goal the plan does not meet. [] when it meets them all.' })
  goalNotMet!: GoalNotMetDto[];
}
