import type { EntityManager } from 'typeorm';
import { conflict, fieldProblem, fieldProblemFailed, notFound } from '../common/api-errors.js';
import { CURRICULUM_ADMIN_ERROR_CODES } from './admin-error-codes.js';
import { canonicalCourseCode } from '../common/course-code.js';
import { Curriculum } from '../curriculum/curriculum.entity.js';
import { Program } from '../curriculum/program.entity.js';
import { RequirementGroup } from '../curriculum/requirement-group.entity.js';
import { deletionStateOf, isWaitingForDeletion } from '../users/account-state.js';

const NO_ACCOUNT = 'No account has this ID';
const NO_PROGRAM = 'No program has this ID';
const NO_COHORT = 'No such cohort in this program';
const NO_GROUP = 'No such requirement group in this cohort';

export const noCatalogCode = (code: string): string => `No catalog course has the code ${code}`;

export const noCatalogCourse = (code: string): string => `${noCatalogCode(code)}; a catalog maintainer adds it first`;

export function parseCourseCode(input: string): { code: string; error: null } | { code: null; error: string } {
  const code = canonicalCourseCode(input);
  return code ? { code, error: null } : { code: null, error: `"${input}" is not a course code (letters A-Z and digits, 2 to 20)` };
}

export function courseCodeOr400(input: string, field = 'courseCode', path = field): string {
  const parsed = parseCourseCode(input);
  if (parsed.error !== null) throw fieldProblemFailed(fieldProblem(path, 'isCourseCode', `${field}: ${parsed.error}`, { value: input }));
  return parsed.code;
}

export async function catalogHas(em: EntityManager, code: string): Promise<boolean> {
  const [course] = await em.query('SELECT 1 FROM "courses" WHERE "code" = $1', [code]);
  return Boolean(course);
}

export async function catalogCodesAmong(em: EntityManager, codes: string[]): Promise<Set<string>> {
  const courses: { code: string }[] = await em.query('SELECT "code" FROM "courses" WHERE "code" = ANY($1::varchar[])', [codes]);
  return new Set(courses.map((course) => course.code));
}

export const notCurriculumCourse = (code: string) => notFound(`${code} is not a course of this curriculum`);

export async function coursesOf(em: EntityManager, curriculumId: string): Promise<Set<string>> {
  const rows: { course_code: string }[] = await em.query(
    `SELECT DISTINCT l."course_code" FROM "requirement_group_courses" l
     JOIN "requirement_groups" g ON g."id" = l."requirement_group_id" WHERE g."curriculum_id" = $1`,
    [curriculumId],
  );
  return new Set(rows.map((row) => row.course_code));
}

export async function assertCurriculumCourse(em: EntityManager, curriculumId: string, code: string): Promise<void> {
  if (!(await coursesOf(em, curriculumId)).has(code)) throw notCurriculumCourse(code);
}

export async function programIn(em: EntityManager, programId: string): Promise<Program> {
  const program = await em.getRepository(Program).findOneBy({ id: programId });
  if (!program) throw notFound(NO_PROGRAM);
  return program;
}

export async function cohortIn(em: EntityManager, programId: string, curriculumId: string): Promise<Curriculum> {
  const cohort = await em.getRepository(Curriculum).findOneBy({ id: curriculumId, programId });
  if (!cohort) throw notFound(NO_COHORT);
  return cohort;
}

export async function groupIn(em: EntityManager, programId: string, curriculumId: string, groupId: string): Promise<RequirementGroup> {
  await cohortIn(em, programId, curriculumId);
  const group = await em.getRepository(RequirementGroup).findOneBy({ id: groupId, curriculumId });
  if (!group) throw notFound(NO_GROUP);
  return group;
}

export async function assertAccountExists(em: EntityManager, userId: string): Promise<void> {
  if (!(await em.query('SELECT 1 FROM "users" WHERE "id" = $1', [userId])).length) throw notFound(NO_ACCOUNT);
}

export async function assertActiveRecipient(em: EntityManager, userId: string): Promise<void> {
  const user = await deletionStateOf(em, userId);
  if (!user) throw notFound(NO_ACCOUNT);
  if (isWaitingForDeletion(user)) throw conflict(CURRICULUM_ADMIN_ERROR_CODES.recipientDeletionPending, 'That account is waiting for deletion');
}
