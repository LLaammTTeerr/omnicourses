import { Injectable } from '@nestjs/common';
import type { EntityManager } from 'typeorm';
import { fieldProblem, fieldProblemFailed } from '../common/api-errors.js';
import { byText } from '../common/collections.js';
import type { RegistrationRuleDto } from '../curriculum/curriculum.dto.js';
import { AdminWriteService } from '../admin-access/admin-write.service.js';
import { duplicateInternship } from './admin-errors.js';
import { cohortIn, courseCodeOr400, coursesOf, groupIn, notCurriculumCourse } from './admin-lookups.js';
import { MAX_OPTION_COURSES, type CourseRegistrationRuleDto, type ExpectedRegistrationRuleDto, type GroupOptionsDto, type SetGroupOptionsDto, type SetRegistrationRuleDto } from './curriculum-admin.dto.js';
import { assertNotChanged, storedOptions, storedRegistrationRule } from './stored-lists.js';

@Injectable()
export class RegistrationRulesAdminService {
  constructor(private readonly writes: AdminWriteService) {}

  setRegistrationRule(callerId: string, programId: string, curriculumId: string, rawCode: string, dto: SetRegistrationRuleDto): Promise<CourseRegistrationRuleDto> {
    const code = courseCodeOr400(rawCode);
    const rule = storedRule(dto);
    return this.writes.run(callerId, { program: programId }, async (em) => {
      await cohortIn(em, programId, curriculumId);
      await assertRuleCourses(em, curriculumId, code, rule.directlyAfter);
      await assertRuleSeen(em, curriculumId, code, dto);
      if (isEmptyRule(rule)) return deleteRule(em, curriculumId, code);
      if (rule.isInternship) await assertNoOtherInternship(em, curriculumId, code);
      await saveRule(em, curriculumId, code, rule);
      return { courseCode: code, registrationRule: rule };
    });
  }

  clearRegistrationRule(callerId: string, programId: string, curriculumId: string, rawCode: string, dto: ExpectedRegistrationRuleDto = {}): Promise<CourseRegistrationRuleDto> {
    const code = courseCodeOr400(rawCode);
    return this.writes.run(callerId, { program: programId }, async (em) => {
      await cohortIn(em, programId, curriculumId);
      await assertRuleSeen(em, curriculumId, code, dto);
      return deleteRule(em, curriculumId, code);
    });
  }

  setGroupOptions(callerId: string, programId: string, curriculumId: string, groupId: string, dto: SetGroupOptionsDto): Promise<GroupOptionsDto> {
    const options = dto.options.map(optionCodes);
    return this.writes.run(callerId, { program: programId }, async (em) => {
      await groupIn(em, programId, curriculumId, groupId);
      await assertGroupLinks(em, groupId, options);
      await assertNotChanged(dto.expected?.map((codes) => [...codes].sort(byText)), () => storedOptions(em, groupId));
      await saveOptions(em, groupId, options);
      return { requirementGroupId: groupId, options };
    });
  }
}

const assertRuleSeen = (em: EntityManager, curriculumId: string, code: string, { expected }: ExpectedRegistrationRuleDto): Promise<void> =>
  assertNotChanged(expected && storedRule(expected), () => storedRegistrationRule(em, curriculumId, code));

function storedRule(dto: RegistrationRuleDto): RegistrationRuleDto {
  return {
    earliest: dto.earliest && { yearOfStudy: dto.earliest.yearOfStudy, number: dto.earliest.number },
    creditMinimum: dto.creditMinimum && { credits: dto.creditMinimum.credits, from: { year: dto.creditMinimum.from.year, number: dto.creditMinimum.from.number } },
    isInternship: dto.isInternship,
    directlyAfter: dto.directlyAfter === null ? null : courseCodeOr400(dto.directlyAfter, 'directlyAfter'),
  };
}

const isEmptyRule = (rule: RegistrationRuleDto): boolean => rule.earliest === null && rule.creditMinimum === null && !rule.isInternship && rule.directlyAfter === null;

async function assertRuleCourses(em: EntityManager, curriculumId: string, code: string, directlyAfter: string | null): Promise<void> {
  const courses = await coursesOf(em, curriculumId);
  if (!courses.has(code)) throw notCurriculumCourse(code);
  if (directlyAfter === code) throw fieldProblemFailed(fieldProblem('directlyAfter', 'directlyAfterItself', `directlyAfter: ${code} cannot be registered right after itself`));
  if (directlyAfter !== null && !courses.has(directlyAfter)) {
    throw fieldProblemFailed(fieldProblem('directlyAfter', 'directlyAfterOutsideCurriculum', `directlyAfter: ${directlyAfter} not a course of this curriculum; link it to a group first`, { codes: [directlyAfter] }));
  }
  if (directlyAfter !== null) await assertNoLoop(em, curriculumId, code, directlyAfter);
}

async function assertNoLoop(em: EntityManager, curriculumId: string, code: string, directlyAfter: string): Promise<void> {
  const rows: { course_code: string; directly_after_course_code: string }[] = await em.query(
    'SELECT "course_code", "directly_after_course_code" FROM "course_registration_rules" WHERE "curriculum_id" = $1 AND "directly_after_course_code" IS NOT NULL',
    [curriculumId],
  );
  const follows = new Map(rows.map((row) => [row.course_code, row.directly_after_course_code]));
  const chain = [code, directlyAfter];
  for (let next = follows.get(directlyAfter); next !== undefined && !chain.includes(next); next = follows.get(next)) chain.push(next);
  const last = follows.get(chain.at(-1)!);
  if (last === code) throw fieldProblemFailed(fieldProblem('directlyAfter', 'directlyAfterLoop', `directlyAfter: ${[...chain, code].join(' → ')} would register each course right after another in a loop`, { codes: [...chain, code] }));
}

async function deleteRule(em: EntityManager, curriculumId: string, code: string): Promise<CourseRegistrationRuleDto> {
  await em.query('DELETE FROM "course_registration_rules" WHERE "curriculum_id" = $1 AND "course_code" = $2', [curriculumId, code]);
  return { courseCode: code, registrationRule: null };
}

async function assertNoOtherInternship(em: EntityManager, curriculumId: string, code: string): Promise<void> {
  const [other]: { course_code: string }[] = await em.query(
    'SELECT "course_code" FROM "course_registration_rules" WHERE "curriculum_id" = $1 AND "is_internship" AND "course_code" <> $2',
    [curriculumId, code],
  );
  if (other) throw duplicateInternship(other.course_code);
}

async function saveRule(em: EntityManager, curriculumId: string, code: string, rule: RegistrationRuleDto): Promise<void> {
  await em.query(
    `INSERT INTO "course_registration_rules"
       ("curriculum_id", "course_code", "earliest_year_of_study", "earliest_term_number", "accumulated_credits_min", "credits_min_from_year", "credits_min_from_term_number", "is_internship", "directly_after_course_code")
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
     ON CONFLICT ("curriculum_id", "course_code") DO UPDATE SET
       "earliest_year_of_study" = EXCLUDED."earliest_year_of_study",
       "earliest_term_number" = EXCLUDED."earliest_term_number",
       "accumulated_credits_min" = EXCLUDED."accumulated_credits_min",
       "credits_min_from_year" = EXCLUDED."credits_min_from_year",
       "credits_min_from_term_number" = EXCLUDED."credits_min_from_term_number",
       "is_internship" = EXCLUDED."is_internship",
       "directly_after_course_code" = EXCLUDED."directly_after_course_code",
       "updated_at" = now()`,
    [
      curriculumId,
      code,
      rule.earliest?.yearOfStudy ?? null,
      rule.earliest?.number ?? null,
      rule.creditMinimum?.credits ?? null,
      rule.creditMinimum?.from.year ?? null,
      rule.creditMinimum?.from.number ?? null,
      rule.isInternship,
      rule.directlyAfter,
    ],
  );
}

function optionCode(value: unknown, option: number, position: number): string {
  const field = `options[${option}][${position}]`;
  const path = `options.${option}.${position}`;
  if (typeof value !== 'string') throw fieldProblemFailed(fieldProblem(path, 'isString', `${field} must be a string`));
  return courseCodeOr400(value, field, path);
}

function optionCodes(sent: unknown[], option: number): string[] {
  if (sent.length > MAX_OPTION_COURSES) {
    throw fieldProblemFailed(fieldProblem(`options.${option}`, 'arrayMaxSize', `options[${option}] must contain no more than ${MAX_OPTION_COURSES} elements`, { max: MAX_OPTION_COURSES }));
  }
  const codes = sent.map((value, position) => optionCode(value, option, position));
  const repeated = [...new Set(codes.filter((code, i) => codes.indexOf(code) !== i))];
  if (repeated.length) {
    throw fieldProblemFailed(fieldProblem(`options.${option}`, 'optionCourseRepeated', `options[${option}]: ${repeated.join(', ')} listed more than once`, { codes: repeated }));
  }
  return codes.sort(byText);
}

async function assertGroupLinks(em: EntityManager, groupId: string, options: string[][]): Promise<void> {
  const rows: { course_code: string }[] = await em.query('SELECT "course_code" FROM "requirement_group_courses" WHERE "requirement_group_id" = $1', [groupId]);
  const linked = new Set(rows.map((row) => row.course_code));
  const outside = [...new Set(options.flat())].filter((code) => !linked.has(code));
  if (outside.length) {
    throw fieldProblemFailed(fieldProblem('options', 'optionCourseOutsideGroup', `options: ${outside.join(', ')} not a course of this group; link it to the group first`, { codes: outside }));
  }
}

async function saveOptions(em: EntityManager, groupId: string, options: string[][]): Promise<void> {
  await em.query('DELETE FROM "requirement_group_option_courses" WHERE "requirement_group_id" = $1', [groupId]);
  const rows = options.flatMap((codes, i) => codes.map((code) => ({ option: i + 1, code })));
  if (!rows.length) return;
  await em.query(
    `INSERT INTO "requirement_group_option_courses" ("requirement_group_id", "option_number", "course_code")
     SELECT $1, o, c FROM unnest($2::smallint[], $3::varchar[]) AS t(o, c)`,
    [groupId, rows.map((row) => row.option), rows.map((row) => row.code)],
  );
}
