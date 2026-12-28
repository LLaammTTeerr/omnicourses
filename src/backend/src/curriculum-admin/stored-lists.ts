import { isDeepStrictEqual } from 'node:util';
import type { EntityManager } from 'typeorm';
import { conflict } from '../common/api-errors.js';
import { byText } from '../common/collections.js';
import { CourseOfferingTerm, CoursePrerequisiteList, CourseRegistrationRule } from '../curriculum/course-rules.entities.js';
import { optionsOf, toRegistrationRule } from '../curriculum/curriculum-rules.reader.js';
import type { RegistrationRuleDto } from '../curriculum/curriculum.dto.js';
import { RequirementGroupOptionCourse } from '../curriculum/requirement-group.entity.js';
import { CURRICULUM_ADMIN_ERROR_CODES } from './admin-error-codes.js';

export async function assertNotChanged<T>(expected: T | undefined, stored: () => Promise<T>): Promise<void> {
  if (expected === undefined || isDeepStrictEqual(expected, await stored())) return;
  throw conflict(CURRICULUM_ADMIN_ERROR_CODES.listChanged, 'The recorded value changed since it was read; read it again before replacing it');
}

export async function storedPrerequisites(em: EntityManager, curriculumId: string, courseCode: string): Promise<string[] | null> {
  const list = await em.getRepository(CoursePrerequisiteList).findOne({ where: { curriculumId, courseCode }, relations: { prerequisites: true } });
  return list && list.prerequisites.map((row) => row.prerequisiteCode).sort(byText);
}

export async function storedTerms(em: EntityManager, curriculumId: string, courseCode: string): Promise<number[] | null> {
  const rows = await em.getRepository(CourseOfferingTerm).findBy({ curriculumId, courseCode });
  return rows.length ? rows.map((row) => row.termNumber).sort((a, b) => a - b) : null;
}

export async function storedRegistrationRule(em: EntityManager, curriculumId: string, courseCode: string): Promise<RegistrationRuleDto | null> {
  const row = await em.getRepository(CourseRegistrationRule).findOneBy({ curriculumId, courseCode });
  return row && toRegistrationRule(row);
}

export async function storedOptions(em: EntityManager, requirementGroupId: string): Promise<string[][]> {
  return optionsOf(await em.getRepository(RequirementGroupOptionCourse).findBy({ requirementGroupId }));
}
