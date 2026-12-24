import { applyDecorators } from '@nestjs/common';
import { ApiConflictResponse, ApiNotFoundResponse, ApiProperty } from '@nestjs/swagger';
import { ApiErrorDto, badRequest, conflict, notFound } from '../common/api-errors.js';
import { NO_CURRICULUM_MESSAGE } from '../curriculum/curriculum-errors.js';
import { AUDIT_UNAVAILABLE_CODES } from '../rules/types.js';

export const PLAN_ERROR_CODES = {
  programNotOffered: 'program_not_offered',
  planLimitReached: 'plan_limit_reached',
  curriculumNotFound: 'curriculum_not_found',
  unknownCourse: 'unknown_course',
  requirementGroupNotInCurriculum: 'requirement_group_not_in_curriculum',
  programNotSupported: 'program_not_supported',
  planChanged: 'plan_changed',
} as const;

export const PLANNED_PROGRAMS = ['APCS'];

const PLAN_GENERATOR_UNAVAILABLE_CODES = [...AUDIT_UNAVAILABLE_CODES, PLAN_ERROR_CODES.programNotSupported] as const;

class PlanGeneratorUnavailableDto {
  @ApiProperty({ example: 409 })
  statusCode!: number;

  @ApiProperty({ enum: PLAN_GENERATOR_UNAVAILABLE_CODES })
  code!: (typeof PLAN_GENERATOR_UNAVAILABLE_CODES)[number];

  @ApiProperty()
  message!: string;
}

export const planNotFound = () => notFound('No plan with this id');

export const programNotOffered = (programCode: string, cohortYear: number) =>
  badRequest(PLAN_ERROR_CODES.programNotOffered, `Onboarding does not offer ${programCode} ${cohortYear} to students`);

export const planLimitReached = (limit: number) => badRequest(PLAN_ERROR_CODES.planLimitReached, `A student may keep at most ${limit} plans`);

export const noCurriculumForPlan = () => badRequest(PLAN_ERROR_CODES.curriculumNotFound, NO_CURRICULUM_MESSAGE);

export const unknownCourses = (codes: string[]) => badRequest(PLAN_ERROR_CODES.unknownCourse, `No course in the catalog has the code ${codes.join(', ')}`);

export const requirementGroupsNotInCurriculum = (groupIds: string[]) =>
  badRequest(PLAN_ERROR_CODES.requirementGroupNotInCurriculum, `Requirement group ${groupIds.join(', ')} is not in the plan's curriculum`);

export const planChanged = () => conflict(PLAN_ERROR_CODES.planChanged, 'The plan changed since this copy of it was loaded; load it again before saving');

export const PlanNotFoundResponse = () =>
  applyDecorators(ApiNotFoundResponse({ type: ApiErrorDto, description: '`not_found`: no plan with this id among the signed-in student’s plans (another student’s plan included).' }));

export const programNotSupported = (programCode: string) =>
  conflict(PLAN_ERROR_CODES.programNotSupported, `The plan generator covers ${PLANNED_PROGRAMS.join(', ')} only, not ${programCode}`);

export const PlanGeneratorResponses = () =>
  applyDecorators(
    ApiConflictResponse({
      type: PlanGeneratorUnavailableDto,
      description: `\`onboarding_required\`: onboarding is not finished, so there is no program and cohort; send the student to onboarding. \`curriculum_not_found\`: no curriculum for the student's program and cohort. \`${PLAN_ERROR_CODES.programNotSupported}\`: the planner covers ${PLANNED_PROGRAMS.join(', ')} only. As GET /users/me/audit answers the first two.`,
    }),
  );
