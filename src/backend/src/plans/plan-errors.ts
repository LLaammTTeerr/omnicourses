import { applyDecorators } from '@nestjs/common';
import { ApiNotFoundResponse } from '@nestjs/swagger';
import { ApiErrorDto, badRequest, notFound } from '../common/api-errors.js';
import { NO_CURRICULUM_MESSAGE } from '../curriculum/curriculum-errors.js';

export const PLAN_ERROR_CODES = {
  programNotOffered: 'program_not_offered',
  planLimitReached: 'plan_limit_reached',
  curriculumNotFound: 'curriculum_not_found',
  unknownCourse: 'unknown_course',
  requirementGroupNotInCurriculum: 'requirement_group_not_in_curriculum',
} as const;

export const planNotFound = () => notFound('No plan with this id');

export const programNotOffered = (programCode: string, cohortYear: number) =>
  badRequest(PLAN_ERROR_CODES.programNotOffered, `Onboarding does not offer ${programCode} ${cohortYear} to students`);

export const planLimitReached = (limit: number) => badRequest(PLAN_ERROR_CODES.planLimitReached, `A student may keep at most ${limit} plans`);

export const noCurriculumForPlan = () => badRequest(PLAN_ERROR_CODES.curriculumNotFound, NO_CURRICULUM_MESSAGE);

export const unknownCourses = (codes: string[]) => badRequest(PLAN_ERROR_CODES.unknownCourse, `No course in the catalog has the code ${codes.join(', ')}`);

export const requirementGroupsNotInCurriculum = (groupIds: string[]) =>
  badRequest(PLAN_ERROR_CODES.requirementGroupNotInCurriculum, `Requirement group ${groupIds.join(', ')} is not in the plan's curriculum`);

export const PlanNotFoundResponse = () =>
  applyDecorators(ApiNotFoundResponse({ type: ApiErrorDto, description: '`not_found`: no plan with this id among the signed-in student’s plans (another student’s plan included).' }));
