import type { DataSource, EntityManager } from 'typeorm';
import { describe, expect, it, vi } from 'vitest';
import type { AdminWriteService } from '../admin-access/admin-write.service.js';
import { CurriculumAdminService } from './curriculum-admin.service.js';

const CALLER = '00000000-0000-4000-8000-0000000000aa';
const PROGRAM = '00000000-0000-4000-8000-0000000000bb';
const COHORT = '00000000-0000-4000-8000-0000000000cc';
const GROUP = '00000000-0000-4000-8000-0000000000dd';

type Rows = (sql: string) => unknown[] | undefined;

const DEFAULT_LINK: Rows = (sql) => (sql.includes('"counts_toward_total"') ? [{ counts_toward_total: true, counts_toward_gpa: true }] : undefined);
const LINKED_ELSEWHERE: Rows = (sql) => (sql.includes('l."requirement_group_id" <> $3') ? [{}] : undefined);
const OWN_PREREQUISITES: Rows = (sql) => (sql.startsWith('SELECT 1 FROM "course_prerequisite_lists"') ? [{}] : undefined);
const OWN_TERMS: Rows = (sql) => (sql.startsWith('SELECT 1 FROM "course_offering_terms"') ? [{}] : undefined);

function unlinkService(...answers: Rows[]) {
  const query = vi.fn(async (sql: string) => answers.map((rows) => rows(sql)).find((rows) => rows !== undefined) ?? []);
  const em = { query, getRepository: () => ({ findOneBy: async () => ({ id: GROUP }) }) } as unknown as EntityManager;
  const writes = { run: vi.fn((_c: string, _need: unknown, write: (em: EntityManager) => Promise<unknown>) => write(em)) } as unknown as AdminWriteService;
  return { service: new CurriculumAdminService({} as DataSource, writes), query };
}

const deletes = (query: { mock: { calls: unknown[][] } }) => query.mock.calls.map((call) => String(call[0])).filter((sql) => sql.startsWith('DELETE'));
const refusalOf = (promise: Promise<unknown>) => promise.then(() => null, (error: unknown) => (error as { getResponse(): Record<string, unknown> }).getResponse());

describe('CurriculumAdminService.unlinkCourse and the rules that name the course', () => {
  it('unlinks a course whose own rules are recorded when another group of the cohort still links it', async () => {
    const { service, query } = unlinkService(DEFAULT_LINK, LINKED_ELSEWHERE, OWN_PREREQUISITES, OWN_TERMS);
    await expect(service.unlinkCourse(CALLER, PROGRAM, COHORT, GROUP, 'ZZ101')).resolves.toBeUndefined();
    expect(deletes(query)).toEqual(['DELETE FROM "requirement_group_courses" WHERE "requirement_group_id" = $1 AND "course_code" = $2']);
  });

  it('refuses the last link of a course whose prerequisites are recorded, naming them', async () => {
    const { service, query } = unlinkService(DEFAULT_LINK, OWN_PREREQUISITES);
    await expect(refusalOf(service.unlinkCourse(CALLER, PROGRAM, COHORT, GROUP, 'ZZ101'))).resolves.toMatchObject({
      code: 'referenced_item',
      references: ['prerequisites of ZZ101 are recorded'],
    });
    expect(deletes(query)).toEqual([]);
  });

  it('refuses the last link of a course whose offering terms are recorded, naming them', async () => {
    const { service, query } = unlinkService(DEFAULT_LINK, OWN_TERMS);
    await expect(refusalOf(service.unlinkCourse(CALLER, PROGRAM, COHORT, GROUP, 'ZZ101'))).resolves.toMatchObject({
      code: 'referenced_item',
      references: ['offering terms of ZZ101 are recorded'],
    });
    expect(deletes(query)).toEqual([]);
  });
});
