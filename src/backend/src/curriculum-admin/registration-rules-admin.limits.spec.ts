import type { EntityManager } from 'typeorm';
import { describe, expect, it, vi } from 'vitest';
import type { AdminWriteService } from '../admin-access/admin-write.service.js';
import type { RegistrationRuleDto } from '../curriculum/curriculum.dto.js';
import { MAX_OPTION_COURSES, type SetGroupOptionsDto } from './curriculum-admin.dto.js';
import { RegistrationRulesAdminService } from './registration-rules-admin.service.js';

const CALLER = '00000000-0000-4000-8000-0000000000aa';
const PROGRAM = '00000000-0000-4000-8000-0000000000bb';
const COHORT = '00000000-0000-4000-8000-0000000000cc';
const GROUP = '00000000-0000-4000-8000-0000000000dd';
const FULL_OPTION = Array.from({ length: MAX_OPTION_COURSES }, (_, i) => `ZZ${1000 + i}`);

function rulesService() {
  const query = vi.fn(async (sql: string) => {
    if (sql.includes('SELECT DISTINCT l."course_code"')) return [{ course_code: 'ZZ101' }];
    if (sql.startsWith('SELECT "course_code" FROM "requirement_group_courses"')) return FULL_OPTION.map((course_code) => ({ course_code }));
    return [];
  });
  const em = { query, getRepository: () => ({ findOneBy: async () => ({ id: GROUP }) }) } as unknown as EntityManager;
  const writes = { run: vi.fn((_c: string, _need: unknown, write: (em: EntityManager) => Promise<unknown>) => write(em)) } as unknown as AdminWriteService;
  return { service: new RegistrationRulesAdminService(writes), query };
}

const writesOf = (query: { mock: { calls: unknown[][] } }) =>
  query.mock.calls.map((call) => /^(INSERT INTO|DELETE FROM) "(\w+)"/.exec(String(call[0]))).flatMap((match) => (match ? [`${match[1]} ${match[2]}`] : []));

describe('RegistrationRulesAdminService records a rule with one part set', () => {
  const ONE_PART: [string, RegistrationRuleDto][] = [
    ['an earliest term', { earliest: { yearOfStudy: 3, number: 1 }, creditMinimum: null, isInternship: false, directlyAfter: null }],
    ['a credit minimum', { earliest: null, creditMinimum: { credits: 90, from: { year: 2026, number: 1 } }, isInternship: false, directlyAfter: null }],
  ];

  it.each(ONE_PART)('saves a rule that records only %s instead of clearing it', async (_part, rule) => {
    const { service, query } = rulesService();
    await expect(service.setRegistrationRule(CALLER, PROGRAM, COHORT, 'ZZ101', rule)).resolves.toEqual({ courseCode: 'ZZ101', registrationRule: rule });
    expect(writesOf(query)).toEqual(['INSERT INTO course_registration_rules']);
  });
});

describe('RegistrationRulesAdminService group options', () => {
  it(`accepts an option of exactly ${MAX_OPTION_COURSES} courses`, async () => {
    const { service } = rulesService();
    await expect(service.setGroupOptions(CALLER, PROGRAM, COHORT, GROUP, { options: [FULL_OPTION] } as SetGroupOptionsDto)).resolves.toEqual({ requirementGroupId: GROUP, options: [FULL_OPTION] });
  });
});
