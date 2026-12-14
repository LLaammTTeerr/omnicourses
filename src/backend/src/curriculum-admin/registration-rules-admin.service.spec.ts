import type { EntityManager } from 'typeorm';
import { describe, expect, it, vi } from 'vitest';
import type { AdminWriteService } from '../admin-access/admin-write.service.js';
import type { RegistrationRuleDto } from '../curriculum/curriculum.dto.js';
import { MAX_OPTION_COURSES, type SetGroupOptionsDto } from './curriculum-admin.dto.js';
import { RegistrationRulesAdminService } from './registration-rules-admin.service.js';

const CALLER = 'caller';
const PROGRAM = 'program';
const COHORT = 'cohort';
const GROUP = 'group';
const COURSES_IN_COHORT = ['ZZ101', 'ZZ102', 'ZZ404'].map((course_code) => ({ course_code }));

function rulesService(answers: { internship?: string; linked?: string[]; follows?: Record<string, string> } = {}) {
  const query = vi.fn(async (sql: string) => {
    if (sql.includes('SELECT DISTINCT l."course_code"')) return COURSES_IN_COHORT;
    if (sql.includes('"is_internship" AND')) return answers.internship ? [{ course_code: answers.internship }] : [];
    if (sql.includes('"directly_after_course_code" IS NOT NULL')) return Object.entries(answers.follows ?? {}).map(([course_code, directly_after_course_code]) => ({ course_code, directly_after_course_code }));
    if (sql.startsWith('SELECT "course_code" FROM "requirement_group_courses"')) return (answers.linked ?? []).map((course_code) => ({ course_code }));
    return [];
  });
  const em = { query, getRepository: () => ({ findOneBy: async () => ({ id: GROUP }) }) } as unknown as EntityManager;
  const writes = { run: vi.fn((_c: string, _need: unknown, write: (em: EntityManager) => Promise<unknown>) => write(em)) } as unknown as AdminWriteService;
  return { service: new RegistrationRulesAdminService(writes), query, writes };
}

const writesOf = (query: { mock: { calls: unknown[][] } }) => query.mock.calls.filter((call) => /^(INSERT|DELETE|UPDATE)/.test(String(call[0])));
const failureOf = async (promise: Promise<unknown>) => promise.then(() => null, (error: unknown) => error as { getStatus(): number; getResponse(): Record<string, unknown> });

const THESIS: RegistrationRuleDto = { earliest: { yearOfStudy: 4, number: 2 }, creditMinimum: { credits: 140, from: { year: 2026, number: 1 } }, isInternship: false, directlyAfter: null };

describe('RegistrationRulesAdminService registration rules (ADR 0022)', () => {
  it('records the whole rule of a course of the cohort under the program grant, replacing the old one', async () => {
    const { service, query, writes } = rulesService();
    await expect(service.setRegistrationRule(CALLER, PROGRAM, COHORT, 'zz101', THESIS)).resolves.toEqual({ courseCode: 'ZZ101', registrationRule: THESIS });
    expect(writes.run).toHaveBeenCalledWith(CALLER, { program: PROGRAM }, expect.any(Function));
    const [sql, params] = (writesOf(query) as [string, unknown[]][])[0]!;
    expect(sql).toContain('ON CONFLICT ("curriculum_id", "course_code") DO UPDATE');
    expect(params).toEqual([COHORT, 'ZZ101', 4, 2, 140, 2026, 1, false, null]);
  });

  it('stores an absent earliest term and credit minimum as nulls', async () => {
    const { service, query } = rulesService();
    const internship = { earliest: null, creditMinimum: null, isInternship: true, directlyAfter: null };
    await expect(service.setRegistrationRule(CALLER, PROGRAM, COHORT, 'ZZ404', internship)).resolves.toEqual({ courseCode: 'ZZ404', registrationRule: internship });
    expect(writesOf(query)[0]![1]).toEqual([COHORT, 'ZZ404', null, null, null, null, null, true, null]);
  });

  it('answers only the fields of the rule, whatever else the body object carries', async () => {
    const { service } = rulesService();
    const sent = { ...THESIS, earliest: Object.assign({ extra: 1 }, THESIS.earliest) } as RegistrationRuleDto;
    expect((await service.setRegistrationRule(CALLER, PROGRAM, COHORT, 'ZZ101', sent)).registrationRule).toEqual(THESIS);
  });

  it('refuses a second internship with 409 duplicate_internship naming the recorded one, writing nothing', async () => {
    const { service, query } = rulesService({ internship: 'ZZ404' });
    const failure = await failureOf(service.setRegistrationRule(CALLER, PROGRAM, COHORT, 'ZZ101', { ...THESIS, isInternship: true }));
    expect(failure?.getStatus()).toBe(409);
    expect(failure?.getResponse()).toMatchObject({ code: 'duplicate_internship', references: ['ZZ404 is the internship'] });
    expect(writesOf(query)).toEqual([]);
  });

  it('does not ask about the internship when the rule does not mark one', async () => {
    const { service, query } = rulesService({ internship: 'ZZ404' });
    await service.setRegistrationRule(CALLER, PROGRAM, COHORT, 'ZZ101', THESIS);
    expect(query.mock.calls.some((call) => String(call[0]).includes('"is_internship" AND'))).toBe(false);
  });

  it('answers 404 for a course outside the cohort and 400 for a malformed code, writing nothing', async () => {
    const { service, query } = rulesService();
    expect((await failureOf(service.setRegistrationRule(CALLER, PROGRAM, COHORT, 'ZZ999', THESIS)))?.getStatus()).toBe(404);
    expect(() => service.setRegistrationRule(CALLER, PROGRAM, COHORT, 'no way', THESIS)).toThrow(expect.objectContaining({ status: 400 }));
    expect(writesOf(query)).toEqual([]);
  });

  it('clears the rule when the rule sent records nothing, so no empty row is stored', async () => {
    const { service, query } = rulesService();
    const nothing = { earliest: null, creditMinimum: null, isInternship: false, directlyAfter: null };
    await expect(service.setRegistrationRule(CALLER, PROGRAM, COHORT, 'ZZ101', nothing)).resolves.toEqual({ courseCode: 'ZZ101', registrationRule: null });
    expect(writesOf(query)).toEqual([['DELETE FROM "course_registration_rules" WHERE "curriculum_id" = $1 AND "course_code" = $2', [COHORT, 'ZZ101']]]);
  });

  it('records the course a course is registered right after, and keeps a rule that records only that (#449 PR 3)', async () => {
    const { service, query } = rulesService();
    const capstone = { earliest: null, creditMinimum: null, isInternship: false, directlyAfter: 'zz101' };
    await expect(service.setRegistrationRule(CALLER, PROGRAM, COHORT, 'ZZ102', capstone)).resolves.toEqual({ courseCode: 'ZZ102', registrationRule: { ...capstone, directlyAfter: 'ZZ101' } });
    const [sql, params] = (writesOf(query) as [string, unknown[]][])[0]!;
    expect(sql).toContain('"directly_after_course_code" = EXCLUDED."directly_after_course_code"');
    expect(params).toEqual([COHORT, 'ZZ102', null, null, null, null, null, false, 'ZZ101']);
  });

  it('refuses a course registered right after itself, after a course outside the cohort or after a malformed code with 400, writing nothing', async () => {
    const { service, query } = rulesService();
    const after = (directlyAfter: string) => ({ ...THESIS, directlyAfter });
    expect((await failureOf(service.setRegistrationRule(CALLER, PROGRAM, COHORT, 'ZZ102', after('ZZ102'))))?.getResponse()).toMatchObject({
      code: 'validation_failed',
      fieldErrors: [{ field: 'directlyAfter', rule: 'directlyAfterItself' }],
    });
    expect((await failureOf(service.setRegistrationRule(CALLER, PROGRAM, COHORT, 'ZZ102', after('ZZ999'))))?.getResponse()).toMatchObject({
      code: 'validation_failed',
      fieldErrors: [{ field: 'directlyAfter', rule: 'directlyAfterOutsideCurriculum', values: { codes: ['ZZ999'] } }],
    });
    expect(() => service.setRegistrationRule(CALLER, PROGRAM, COHORT, 'ZZ102', after('no way'))).toThrow(expect.objectContaining({ status: 400 }));
    expect(writesOf(query)).toEqual([]);
  });

  it('refuses a course registered right after a course that already follows it, directly or through a chain, with 400 directlyAfterLoop', async () => {
    const after = (directlyAfter: string) => ({ ...THESIS, directlyAfter });
    const direct = await failureOf(rulesService({ follows: { ZZ101: 'ZZ102' } }).service.setRegistrationRule(CALLER, PROGRAM, COHORT, 'ZZ102', after('ZZ101')));
    expect(direct?.getResponse()).toMatchObject({ fieldErrors: [{ field: 'directlyAfter', rule: 'directlyAfterLoop', values: { codes: ['ZZ102', 'ZZ101', 'ZZ102'] } }] });
    const { service, query } = rulesService({ follows: { ZZ101: 'ZZ404', ZZ404: 'ZZ102' } });
    const chained = await failureOf(service.setRegistrationRule(CALLER, PROGRAM, COHORT, 'ZZ102', after('ZZ101')));
    expect(chained?.getResponse()).toMatchObject({ fieldErrors: [{ rule: 'directlyAfterLoop', values: { codes: ['ZZ102', 'ZZ101', 'ZZ404', 'ZZ102'] } }] });
    expect(writesOf(query)).toEqual([]);
    await expect(rulesService({ follows: { ZZ404: 'ZZ101' } }).service.setRegistrationRule(CALLER, PROGRAM, COHORT, 'ZZ102', after('ZZ101'))).resolves.toMatchObject({ courseCode: 'ZZ102' });
  });

  it('clears the rule of a course, leaving it without one', async () => {
    const { service, query } = rulesService();
    await expect(service.clearRegistrationRule(CALLER, PROGRAM, COHORT, 'zz101')).resolves.toEqual({ courseCode: 'ZZ101', registrationRule: null });
    expect(writesOf(query)).toEqual([['DELETE FROM "course_registration_rules" WHERE "curriculum_id" = $1 AND "course_code" = $2', [COHORT, 'ZZ101']]]);
  });
});

describe('RegistrationRulesAdminService group options (ADR 0022)', () => {
  const set = (options: unknown[][]) => ({ options }) as SetGroupOptionsDto;

  it('replaces the options of the group, numbered in order, each option’s codes sorted', async () => {
    const { service, query } = rulesService({ linked: ['ZZ101', 'ZZ102', 'ZZ103'] });
    await expect(service.setGroupOptions(CALLER, PROGRAM, COHORT, GROUP, set([[' zz101 '], ['ZZ103', 'zz102']]))).resolves.toEqual({
      requirementGroupId: GROUP,
      options: [['ZZ101'], ['ZZ102', 'ZZ103']],
    });
    expect(writesOf(query)).toEqual([
      ['DELETE FROM "requirement_group_option_courses" WHERE "requirement_group_id" = $1', [GROUP]],
      [expect.stringContaining('unnest($2::smallint[], $3::varchar[])'), [GROUP, [1, 2, 2], ['ZZ101', 'ZZ102', 'ZZ103']]],
    ]);
  });

  it('records no options for an empty list, inserting nothing', async () => {
    const { service, query } = rulesService();
    await expect(service.setGroupOptions(CALLER, PROGRAM, COHORT, GROUP, set([]))).resolves.toEqual({ requirementGroupId: GROUP, options: [] });
    expect(writesOf(query).map((call) => String(call[0]).split(' ')[0])).toEqual(['DELETE']);
  });

  it('refuses a course the group does not link with 400 optionCourseOutsideGroup, writing nothing', async () => {
    const { service, query } = rulesService({ linked: ['ZZ101'] });
    const failure = await failureOf(service.setGroupOptions(CALLER, PROGRAM, COHORT, GROUP, set([['ZZ101'], ['ZZ102', 'ZZ103'], ['ZZ102']])));
    expect(failure?.getResponse()).toMatchObject({
      code: 'validation_failed',
      fieldErrors: [{ field: 'options', rule: 'optionCourseOutsideGroup', values: { codes: ['ZZ102', 'ZZ103'] } }],
    });
    expect(writesOf(query)).toEqual([]);
  });

  it('refuses a course listed twice in one option, a malformed code and an item that is not text, with the path of the item', () => {
    const { service, query } = rulesService({ linked: ['ZZ101'] });
    const refusal = (options: unknown[][]) => {
      try {
        void service.setGroupOptions(CALLER, PROGRAM, COHORT, GROUP, set(options));
      } catch (error) {
        return (error as { getResponse(): { fieldErrors: unknown[] } }).getResponse().fieldErrors;
      }
      return null;
    };
    expect(refusal([['ZZ101', 'zz101']])).toEqual([
      { field: 'options.0', rule: 'optionCourseRepeated', each: false, values: { codes: ['ZZ101'] }, message: 'options[0]: ZZ101 listed more than once' },
    ]);
    expect(refusal([['ZZ101'], ['ZZ101', 'cs.1']])).toMatchObject([{ field: 'options.1.1', rule: 'isCourseCode', values: { value: 'cs.1' } }]);
    expect(refusal([['ZZ101', 7]])).toEqual([{ field: 'options.0.1', rule: 'isString', each: false, values: {}, message: 'options[0][1] must be a string' }]);
    const tooMany = Array.from({ length: MAX_OPTION_COURSES + 1 }, (_, i) => `ZZ${1000 + i}`);
    expect(refusal([['ZZ101'], tooMany])).toEqual([
      { field: 'options.1', rule: 'arrayMaxSize', each: false, values: { max: MAX_OPTION_COURSES }, message: `options[1] must contain no more than ${MAX_OPTION_COURSES} elements` },
    ]);
    expect(writesOf(query)).toEqual([]);
  });

  it('allows a course in two options, as the database does', async () => {
    const { service } = rulesService({ linked: ['ZZ101', 'ZZ102'] });
    await expect(service.setGroupOptions(CALLER, PROGRAM, COHORT, GROUP, set([['ZZ101'], ['ZZ101', 'ZZ102']]))).resolves.toMatchObject({ options: [['ZZ101'], ['ZZ101', 'ZZ102']] });
  });
});
