import { ConflictException } from '@nestjs/common';
import type { DataSource, EntityManager } from 'typeorm';
import { QueryFailedError } from 'typeorm';
import { describe, expect, it, vi } from 'vitest';
import type { AdminWriteService } from '../admin-access/admin-write.service.js';
import { COMBINED_MINIMUM_GROUP_KEY } from '../curriculum/combined-minimum.entity.js';
import { OVERFLOW_FROM_GROUP_KEY, OVERFLOW_TO_GROUP_KEY } from '../curriculum/requirement-group.entity.js';
import { creditTotalMismatch, CurriculumAdminService, isPlanSlotRefusal } from './curriculum-admin.service.js';
import type { CreateRequirementGroupDto, SetOfferingTermsDto, SetPrerequisitesDto, UpdateRequirementGroupDto } from './curriculum-admin.dto.js';

const SLOT_KEY = 'plan_placements_requirement_group_id_fkey';
const refused = (code: string, constraint = SLOT_KEY) =>
  new QueryFailedError('DELETE', [], Object.assign(new Error('synthetic refusal'), { code, constraint, detail: 'Key (id)=(synthetic-id) is referenced' }));

function serviceWith(answers: {
  links?: string[];
  plans?: number;
  overflows?: { from_group_id: string; to_group_id: string }[];
  combinedMinimums?: { combined_minimum_id: string }[];
  unlinkRow?: { counts_toward_total: boolean; counts_toward_gpa: boolean } | null;
  deleteFails?: unknown;
}) {
  const sql: string[] = [];
  const query = vi.fn(async (text: string) => {
    sql.push(text);
    if (text.startsWith('SELECT 1 FROM "curriculums"')) return [{}];
    if (text.startsWith('SELECT "counts_toward_total"')) return answers.unlinkRow === undefined ? [{ counts_toward_total: true, counts_toward_gpa: true }] : answers.unlinkRow ? [answers.unlinkRow] : [];
    if (text.includes('FROM "requirement_group_courses"')) return (answers.links ?? []).map((course_code) => ({ course_code }));
    if (text.includes('FROM "plan_placements"')) return [{ n: answers.plans ?? 0 }];
    if (text.includes('FROM "requirement_group_overflows"')) return answers.overflows ?? [];
    if (text.includes('FROM "combined_minimum_groups"')) return answers.combinedMinimums ?? [];
    if (text.startsWith('DELETE') && answers.deleteFails) throw answers.deleteFails;
    return [];
  });
  const em = { query, getRepository: () => ({ findOneBy: async () => ({ id: 'g' }) }) } as unknown as EntityManager;
  const writes = { run: (_caller: string, _need: unknown, write: (em: EntityManager) => Promise<unknown>) => write(em) } as unknown as AdminWriteService;
  return { service: new CurriculumAdminService({} as DataSource, writes), sql };
}
const deleteGroup = (service: CurriculumAdminService) => service.deleteGroup('caller', 'program', 'cohort', 'g');
const bodyOf = async (promise: Promise<unknown>) => {
  const error = await promise.then(() => null, (e: unknown) => e);
  expect(error).toBeInstanceOf(ConflictException);
  return (error as ConflictException).getResponse();
};

describe('CurriculumAdminService.deleteGroup', () => {
  it('locks the group row before it counts the plans that use it', async () => {
    const { service, sql } = serviceWith({});
    await deleteGroup(service);
    const lockAt = sql.findIndex((s) => s.includes('FOR UPDATE'));
    const countAt = sql.findIndex((s) => s.includes('plan_placements'));
    expect(lockAt).toBeGreaterThanOrEqual(0);
    expect(lockAt).toBeLessThan(countAt);
  });

  it('refuses a group that saved plans use with 409 referenced_item and a count only (#171)', async () => {
    const { service, sql } = serviceWith({ plans: 2 });
    expect(await bodyOf(deleteGroup(service))).toEqual({ statusCode: 409, code: 'referenced_item', message: 'Saved plans use the group; it stays while they name it', references: ['2 saved plans use it'] });
    expect(sql.some((s) => s.startsWith('DELETE'))).toBe(false);
  });

  it('still answers the links refusal first, word for word', async () => {
    const { service } = serviceWith({ links: ['CS420'], plans: 1 });
    expect(await bodyOf(deleteGroup(service))).toEqual({ statusCode: 409, code: 'referenced_item', message: 'The group still links courses; remove them from it first', references: ['links CS420'] });
  });

  it("maps the database's refusal of the plan-slot key to 409, without its IDs", async () => {
    for (const code of ['23001', '23503']) {
      const { service } = serviceWith({ deleteFails: refused(code) });
      const body = await bodyOf(deleteGroup(service));
      expect(body).toEqual({ statusCode: 409, code: 'referenced_item', message: 'Saved plans use the group; it stays while they name it', references: ['saved plans use it'] });
      expect(JSON.stringify(body)).not.toContain('synthetic-id');
    }
  });

  it('refuses a group referenced by overflow or combined-minimum rules with 409 referenced_item before DELETE', async () => {
    const overflowFrom = serviceWith({ overflows: [{ from_group_id: 'g', to_group_id: 'g2' }] });
    expect(await bodyOf(deleteGroup(overflowFrom.service))).toEqual({
      statusCode: 409,
      code: 'referenced_item',
      message: 'Curriculum rules still reference this requirement group; keep it while overflow or combined-minimum rules name it',
      references: ['1 overflow rules name it'],
    });
    expect(overflowFrom.sql.some((s) => s.startsWith('DELETE'))).toBe(false);

    const combined = serviceWith({ combinedMinimums: [{ combined_minimum_id: 'm1' }] });
    expect(await bodyOf(deleteGroup(combined.service))).toEqual({
      statusCode: 409,
      code: 'referenced_item',
      message: 'Curriculum rules still reference this requirement group; keep it while overflow or combined-minimum rules name it',
      references: ['1 combined-minimum rules name it'],
    });
    expect(combined.sql.some((s) => s.startsWith('DELETE'))).toBe(false);

    const both = serviceWith({
      overflows: [{ from_group_id: 'g1', to_group_id: 'g' }],
      combinedMinimums: [{ combined_minimum_id: 'm1' }, { combined_minimum_id: 'm2' }],
    });
    expect(await bodyOf(deleteGroup(both.service))).toEqual({
      statusCode: 409,
      code: 'referenced_item',
      message: 'Curriculum rules still reference this requirement group; keep it while overflow or combined-minimum rules name it',
      references: ['1 overflow rules name it', '2 combined-minimum rules name it'],
    });
    expect(both.sql.some((s) => s.startsWith('DELETE'))).toBe(false);
  });

  it('maps concurrent overflow or combined-minimum FK refusals on DELETE to 409 referenced_item', async () => {
    for (const [constraint, expectedRef] of [
      [OVERFLOW_FROM_GROUP_KEY, 'overflow rules name it'],
      [OVERFLOW_TO_GROUP_KEY, 'overflow rules name it'],
      [COMBINED_MINIMUM_GROUP_KEY, 'combined-minimum rules name it'],
    ] as const) {
      const { service } = serviceWith({ deleteFails: refused('23503', constraint) });
      const body = await bodyOf(deleteGroup(service));
      expect(body).toEqual({
        statusCode: 409,
        code: 'referenced_item',
        message: 'Curriculum rules still reference this requirement group; keep it while overflow or combined-minimum rules name it',
        references: [expectedRef],
      });
      expect(JSON.stringify(body)).not.toContain('synthetic-id');
    }
  });

  it('lets any other database failure through as it is', async () => {
    for (const error of [refused('23001', 'some_other_fkey'), refused('40001'), new Error('connection lost')]) {
      const { service } = serviceWith({ deleteFails: error });
      await expect(deleteGroup(service)).rejects.toBe(error);
    }
  });
});

describe('CurriculumAdminService.unlinkCourse', () => {
  it('refuses to unlink a course carrying non-default credit or GPA counting rules before DELETE', async () => {
    for (const [code, unlinkRow] of [
      ['BAA00021', { counts_toward_total: false, counts_toward_gpa: false }],
      ['BAA00022', { counts_toward_total: false, counts_toward_gpa: true }],
      ['BAA00030', { counts_toward_total: true, counts_toward_gpa: false }],
    ] as const) {
      const { service, sql } = serviceWith({ unlinkRow });
      expect(await bodyOf(service.unlinkCourse('caller', 'program', 'cohort', 'g', code))).toEqual({
        statusCode: 409,
        code: 'referenced_item',
        message: `${code} carries non-default GPA or credit-counting rules that cannot be re-entered through administration yet`,
        references: [`counting_rule:${code}`],
      });
      expect(sql.some((s) => s.startsWith('DELETE'))).toBe(false);
    }
  });

  it('unlinks a course whose counting flags are default true when no curriculum rules reference it', async () => {
    const { service, sql } = serviceWith({ unlinkRow: { counts_toward_total: true, counts_toward_gpa: true } });
    await expect(service.unlinkCourse('caller', 'program', 'cohort', 'g', 'CSC10001')).resolves.toBeUndefined();
    expect(sql.some((s) => s.startsWith('DELETE FROM "requirement_group_courses"'))).toBe(true);
  });
});

describe('isPlanSlotRefusal', () => {
  it('is true only for a restrict or foreign-key refusal on the plan-slot key', () => {
    expect([isPlanSlotRefusal(refused('23001')), isPlanSlotRefusal(refused('23503'))]).toEqual([true, true]);
    expect([isPlanSlotRefusal(refused('23505')), isPlanSlotRefusal(refused('23503', 'other')), isPlanSlotRefusal(new Error('x')), isPlanSlotRefusal(null)]).toEqual([false, false, false, false]);
  });
});

describe('creditTotalMismatch', () => {
  it('accepts a compulsory group with a fixed total, an elective group with a minimum, and either with none', () => {
    expect(creditTotalMismatch({ kind: 'compulsory', creditsTotal: 40, creditsTotalMin: null })).toBeNull();
    expect(creditTotalMismatch({ kind: 'elective', creditsTotal: null, creditsTotalMin: 16 })).toBeNull();
    expect(creditTotalMismatch({ kind: 'compulsory', creditsTotal: null, creditsTotalMin: null })).toBeNull();
    expect(creditTotalMismatch({ kind: 'elective', creditsTotal: null, creditsTotalMin: 0 })).toBeNull();
  });

  it("names the field that holds the other kind's total", () => {
    expect(creditTotalMismatch({ kind: 'compulsory', creditsTotal: null, creditsTotalMin: 16 })?.message).toBe('creditsTotalMin: a compulsory group stores creditsTotal, not a minimum (ADR 0005)');
    expect(creditTotalMismatch({ kind: 'elective', creditsTotal: 40, creditsTotalMin: null })?.message).toBe('creditsTotal: an elective group stores creditsTotalMin, not a fixed total (ADR 0005)');
    expect(creditTotalMismatch({ kind: 'compulsory', creditsTotal: 0, creditsTotalMin: 0 })?.message).toContain('creditsTotalMin');
  });

  it('gives each mismatch the field and a rule of its own', () => {
    expect(creditTotalMismatch({ kind: 'compulsory', creditsTotal: null, creditsTotalMin: 16 })).toMatchObject({ field: 'creditsTotalMin', rule: 'minimumOnCompulsoryGroup', each: false, values: {} });
    expect(creditTotalMismatch({ kind: 'elective', creditsTotal: 40, creditsTotalMin: null })).toMatchObject({ field: 'creditsTotal', rule: 'fixedTotalOnElectiveGroup', each: false, values: {} });
  });
});

const CALLER = '00000000-0000-4000-8000-0000000000aa';
const PROGRAM = '00000000-0000-4000-8000-0000000000bb';
const COHORT = '00000000-0000-4000-8000-0000000000cc';
const GROUP = '00000000-0000-4000-8000-0000000000dd';
const UPDATED_AT = new Date('2026-12-01T00:00:00Z');
const compulsory = { id: GROUP, curriculumId: COHORT, name: 'Core', kind: 'compulsory', officialNotes: null, creditsTotal: 30, creditsTotalMin: null, updatedAt: UPDATED_AT };

function adminService(options: { rows?: (sql: string, parameters?: unknown[]) => unknown[] | undefined; found?: unknown; db?: unknown } = {}) {
  const query = vi.fn(async (sql: string, parameters?: unknown[]) => options.rows?.(sql, parameters) ?? []);
  const repo = {
    findOneBy: vi.fn(async () => (options.found === undefined ? compulsory : options.found)),
    findOneByOrFail: vi.fn(async () => compulsory),
    save: vi.fn(async (fields: object) => ({ ...fields, id: GROUP })),
    update: vi.fn(async () => undefined),
  };
  const em = { query, getRepository: () => repo } as unknown as EntityManager;
  const writes = { run: vi.fn((_c: string, _need: unknown, write: (em: EntityManager) => Promise<unknown>) => write(em)) } as unknown as AdminWriteService;
  return { service: new CurriculumAdminService((options.db ?? {}) as DataSource, writes), query, repo };
}

const COURSES_IN_COHORT = (sql: string) => (sql.includes('SELECT DISTINCT l."course_code"') ? [{ course_code: 'ZZ101' }, { course_code: 'ZZ102' }, { course_code: 'ZZ103' }] : undefined);
const writesOf = (query: { mock: { calls: unknown[][] } }) => query.mock.calls.map((call) => String(call[0])).filter((sql) => /^(INSERT|DELETE|UPDATE)/.test(sql));

describe('CurriculumAdminService.editablePrograms', () => {
  it('groups the cohorts under each program the caller administers, programs by code and cohorts by year', async () => {
    const rows = [
      { id: 'p2', code: 'ZB', name_vi: 'B', curriculum_id: 'c1', curriculum_code: 'ZB2025', cohort_year: 2025 },
      { id: 'p1', code: 'ZA', name_vi: 'A', curriculum_id: 'c3', curriculum_code: 'ZA2025', cohort_year: 2025 },
      { id: 'p1', code: 'ZA', name_vi: 'A', curriculum_id: 'c2', curriculum_code: 'ZA2024', cohort_year: 2024 },
      { id: 'p3', code: 'ZC', name_vi: 'C', curriculum_id: null, curriculum_code: null, cohort_year: null },
    ];
    const query = vi.fn().mockResolvedValue(rows);
    const { service } = adminService({ db: { query } });
    await expect(service.editablePrograms(CALLER)).resolves.toEqual([
      { id: 'p1', code: 'ZA', nameVi: 'A', curricula: [{ id: 'c2', code: 'ZA2024', cohortYear: 2024 }, { id: 'c3', code: 'ZA2025', cohortYear: 2025 }] },
      { id: 'p2', code: 'ZB', nameVi: 'B', curricula: [{ id: 'c1', code: 'ZB2025', cohortYear: 2025 }] },
      { id: 'p3', code: 'ZC', nameVi: 'C', curricula: [] },
    ]);
    expect(query).toHaveBeenCalledWith(expect.stringContaining('program_admin_grants'), [CALLER]);
  });

  it('is empty for a caller who administers no program', async () => {
    const { service } = adminService({ db: { query: vi.fn().mockResolvedValue([]) } });
    await expect(service.editablePrograms(CALLER)).resolves.toEqual([]);
  });

  it('shows the caller their own grants', async () => {
    const { service } = adminService({ db: { manager: { query: vi.fn().mockResolvedValue([]) } } });
    await expect(service.ownGrants(CALLER)).resolves.toEqual({ userId: CALLER, programs: [], permissions: [] });
  });
});

describe('CurriculumAdminService.createGroup and updateGroup', () => {
  const create = { name: 'Core', kind: 'compulsory', creditsTotal: 30, officialNotes: ' ' } as CreateRequirementGroupDto;

  it('creates a group with a blank note as null and returns it', async () => {
    const { service, repo } = adminService();
    await expect(service.createGroup(CALLER, PROGRAM, COHORT, create)).resolves.toMatchObject({ id: GROUP, name: 'Core', kind: 'compulsory', creditsTotal: 30 });
    expect(repo.save).toHaveBeenCalledWith({ curriculumId: COHORT, name: 'Core', officialNotes: null, kind: 'compulsory', creditsTotal: 30, creditsTotalMin: null });
  });

  it('answers 409 for a name the cohort already has, saving nothing', async () => {
    const { service, repo } = adminService({ rows: (sql) => (sql.includes('"requirement_groups" WHERE "curriculum_id"') ? [{}] : undefined) });
    await expect(service.createGroup(CALLER, PROGRAM, COHORT, create)).rejects.toMatchObject({ status: 409 });
    expect(repo.save).not.toHaveBeenCalled();
  });

  it('answers 400 for a total that does not fit the kind, saving nothing', async () => {
    const { service, repo } = adminService();
    await expect(service.createGroup(CALLER, PROGRAM, COHORT, { ...create, creditsTotalMin: 10 })).rejects.toMatchObject({ status: 400 });
    await expect(service.createGroup(CALLER, PROGRAM, COHORT, { name: 'E', kind: 'elective', creditsTotal: 10 } as CreateRequirementGroupDto)).rejects.toMatchObject({ status: 400 });
    expect(repo.save).not.toHaveBeenCalled();
  });

  it('answers 404 for a cohort that is not in the program', async () => {
    const { service } = adminService({ found: null });
    await expect(service.createGroup(CALLER, PROGRAM, COHORT, create)).rejects.toMatchObject({ status: 404 });
  });

  it('updates only the fields sent, and writes nothing when none is sent', async () => {
    const { service, repo } = adminService();
    await service.updateGroup(CALLER, PROGRAM, COHORT, GROUP, { creditsTotal: 36 } as UpdateRequirementGroupDto);
    expect(repo.update).toHaveBeenCalledWith({ id: GROUP }, { creditsTotal: 36 });
    repo.update.mockClear();
    await service.updateGroup(CALLER, PROGRAM, COHORT, GROUP, {} as UpdateRequirementGroupDto);
    expect(repo.update).not.toHaveBeenCalled();
  });

  it('checks the name is free only when the name changes', async () => {
    const { service, query } = adminService();
    await service.updateGroup(CALLER, PROGRAM, COHORT, GROUP, { name: 'Core' } as UpdateRequirementGroupDto);
    expect(query).not.toHaveBeenCalled();
    await service.updateGroup(CALLER, PROGRAM, COHORT, GROUP, { name: 'Renamed' } as UpdateRequirementGroupDto);
    expect(query).toHaveBeenCalledWith(expect.stringContaining('"name" = $2'), [COHORT, 'Renamed']);
  });

  it('answers 409 for a rename onto a name the cohort already has, and 400 for a change of kind the stored total does not fit', async () => {
    const taken = adminService({ rows: (sql) => (sql.includes('"name" = $2') ? [{}] : undefined) });
    await expect(taken.service.updateGroup(CALLER, PROGRAM, COHORT, GROUP, { name: 'Other' } as UpdateRequirementGroupDto)).rejects.toMatchObject({ status: 409 });
    const mismatch = adminService();
    await expect(mismatch.service.updateGroup(CALLER, PROGRAM, COHORT, GROUP, { kind: 'elective' } as UpdateRequirementGroupDto)).rejects.toMatchObject({ status: 400 });
    expect(mismatch.repo.update).not.toHaveBeenCalled();
  });
});

describe('CurriculumAdminService links', () => {
  it('links a catalog course to a group, keeping an existing link', async () => {
    const { service, query } = adminService({ rows: (sql) => (sql.startsWith('SELECT 1 FROM "courses"') ? [{}] : undefined) });
    await service.linkCourse(CALLER, PROGRAM, COHORT, GROUP, 'zz101');
    expect(query).toHaveBeenCalledWith(expect.stringContaining('ON CONFLICT DO NOTHING'), [GROUP, 'ZZ101']);
  });

  it('answers 404 for a course the catalog lacks, and 400 for a malformed code, linking nothing', async () => {
    const { service, query } = adminService();
    await expect(service.linkCourse(CALLER, PROGRAM, COHORT, GROUP, 'ZZ101')).rejects.toMatchObject({ status: 404 });
    expect(() => service.linkCourse(CALLER, PROGRAM, COHORT, GROUP, 'no way')).toThrow(expect.objectContaining({ status: 400 }));
    expect(writesOf(query)).toEqual([]);
  });

  const link = (sql: string) => (sql.includes('"counts_toward_total"') ? [{ counts_toward_total: true, counts_toward_gpa: true }] : undefined);

  it('unlinks a course the group links when the curriculum rules do not name it', async () => {
    const { service, query } = adminService({ rows: link });
    await service.unlinkCourse(CALLER, PROGRAM, COHORT, GROUP, 'zz101');
    expect(query).toHaveBeenCalledWith(expect.stringContaining('DELETE FROM "requirement_group_courses"'), [GROUP, 'ZZ101']);
  });

  it('answers 404 for a course the group does not link', async () => {
    const { service } = adminService();
    await expect(service.unlinkCourse(CALLER, PROGRAM, COHORT, GROUP, 'ZZ101')).rejects.toMatchObject({ status: 404 });
  });

  it('refuses to unlink a course that has its own counting rules, deleting nothing', async () => {
    const { service, query } = adminService({ rows: (sql) => (sql.includes('"counts_toward_total"') ? [{ counts_toward_total: true, counts_toward_gpa: false }] : undefined) });
    await expect(service.unlinkCourse(CALLER, PROGRAM, COHORT, GROUP, 'ZZ101')).rejects.toMatchObject({ status: 409 });
    expect(writesOf(query)).toEqual([]);
  });

  it('refuses to unlink the last link of a course the cohort rules still name, listing them', async () => {
    const rows = (sql: string) => {
      if (sql.includes('"counts_toward_total"')) return [{ counts_toward_total: true, counts_toward_gpa: true }];
      if (sql.includes('FROM "course_prerequisite_lists"')) return [{}];
      if (sql.includes('FROM "course_offering_terms"')) return [{}];
      if (sql.includes('FROM "course_prerequisites"')) return [{ course_code: 'ZZ201' }];
      return undefined;
    };
    const { service, query } = adminService({ rows });
    const failure = await service.unlinkCourse(CALLER, PROGRAM, COHORT, GROUP, 'ZZ101').catch((error: unknown) => error);
    expect(failure).toMatchObject({ status: 409 });
    expect(JSON.stringify((failure as { getResponse(): unknown }).getResponse())).toContain('ZZ201 requires ZZ101');
    expect(writesOf(query)).toEqual([]);
  });

  it('refuses to unlink a course an option of the group names, even when another group links it, deleting nothing (#449)', async () => {
    const rows = (sql: string) => {
      if (sql.includes('"counts_toward_total"')) return [{ counts_toward_total: true, counts_toward_gpa: true }];
      if (sql.includes('FROM "requirement_group_option_courses"')) return [{}];
      if (sql.includes('l."requirement_group_id" <> $3')) return [{}];
      return undefined;
    };
    const { service, query } = adminService({ rows });
    const failure = await service.unlinkCourse(CALLER, PROGRAM, COHORT, GROUP, 'ZZ101').catch((error: unknown) => error);
    expect(failure).toMatchObject({ status: 409 });
    expect((failure as { getResponse(): { references: string[] } }).getResponse().references).toEqual(['an option of the group names ZZ101']);
    expect(writesOf(query)).toEqual([]);
  });

  it('refuses to unlink the last link of a course whose registration rules are recorded (#449)', async () => {
    const rows = (sql: string) => {
      if (sql.includes('"counts_toward_total"')) return [{ counts_toward_total: true, counts_toward_gpa: true }];
      if (sql.includes('FROM "course_registration_rules"') && sql.includes('AND "course_code" = $2')) return [{}];
      return undefined;
    };
    const { service, query } = adminService({ rows });
    const failure = await service.unlinkCourse(CALLER, PROGRAM, COHORT, GROUP, 'ZZ101').catch((error: unknown) => error);
    expect(failure).toMatchObject({ status: 409 });
    expect((failure as { getResponse(): { references: string[] } }).getResponse().references).toEqual(['registration rules of ZZ101 are recorded']);
    expect(writesOf(query)).toEqual([]);
  });

  it('refuses to unlink the last link of a course another course is registered right after (#449)', async () => {
    const rows = (sql: string) => {
      if (sql.includes('"counts_toward_total"')) return [{ counts_toward_total: true, counts_toward_gpa: true }];
      if (sql.includes('"directly_after_course_code" = $2')) return [{ course_code: 'ZZ102' }];
      return undefined;
    };
    const { service, query } = adminService({ rows });
    const failure = await service.unlinkCourse(CALLER, PROGRAM, COHORT, GROUP, 'ZZ101').catch((error: unknown) => error);
    expect(failure).toMatchObject({ status: 409 });
    expect((failure as { getResponse(): { references: string[] } }).getResponse().references).toEqual(['ZZ102 is registered right after ZZ101']);
    expect(writesOf(query)).toEqual([]);
  });

  it('unlinks a course the cohort rules name when another group still links it', async () => {
    const rows = (sql: string) => {
      if (sql.includes('"counts_toward_total"')) return [{ counts_toward_total: true, counts_toward_gpa: true }];
      if (sql.includes('l."requirement_group_id" <> $3')) return [{}];
      return undefined;
    };
    const { service, query } = adminService({ rows });
    await service.unlinkCourse(CALLER, PROGRAM, COHORT, GROUP, 'ZZ101');
    expect(writesOf(query)).toEqual(['DELETE FROM "requirement_group_courses" WHERE "requirement_group_id" = $1 AND "course_code" = $2']);
  });
});

describe('CurriculumAdminService prerequisites', () => {
  const set = (prerequisites: string[]) => ({ prerequisites }) as SetPrerequisitesDto;

  it('saves the prerequisites of a course of the cohort, sorted, replacing the old ones', async () => {
    const { service, query } = adminService({ rows: COURSES_IN_COHORT });
    await expect(service.setPrerequisites(CALLER, PROGRAM, COHORT, 'zz103', set(['zz102', 'ZZ101']))).resolves.toEqual({ courseCode: 'ZZ103', prerequisites: ['ZZ101', 'ZZ102'] });
    expect(writesOf(query).map((sql) => sql.split('"')[1])).toEqual(['course_prerequisite_lists', 'course_prerequisites', 'course_prerequisites']);
  });

  it('saves an empty list as a recorded "no prerequisites" without inserting edges', async () => {
    const { service, query } = adminService({ rows: COURSES_IN_COHORT });
    await expect(service.setPrerequisites(CALLER, PROGRAM, COHORT, 'ZZ103', set([]))).resolves.toEqual({ courseCode: 'ZZ103', prerequisites: [] });
    expect(writesOf(query).map((sql) => sql.split(' ')[0]! + sql.split('"')[1]!)).toEqual(['INSERTcourse_prerequisite_lists', 'DELETEcourse_prerequisites']);
  });

  it('answers 400 for a prerequisite listed twice or outside the cohort, and 404 for a course outside it, writing nothing', async () => {
    const { service, query } = adminService({ rows: COURSES_IN_COHORT });
    expect(() => service.setPrerequisites(CALLER, PROGRAM, COHORT, 'ZZ103', set(['ZZ101', 'zz101']))).toThrow(expect.objectContaining({ status: 400 }));
    await expect(service.setPrerequisites(CALLER, PROGRAM, COHORT, 'ZZ103', set(['ZZ999']))).rejects.toMatchObject({ status: 400 });
    await expect(service.setPrerequisites(CALLER, PROGRAM, COHORT, 'ZZ999', set(['ZZ101']))).rejects.toMatchObject({ status: 404 });
    expect(writesOf(query)).toEqual([]);
  });

  it('refuses a prerequisite that closes a cycle with 400, naming the cycle, writing nothing', async () => {
    const rows = (sql: string) => (sql.includes('FROM "course_prerequisites" WHERE "curriculum_id"') ? [{ course_code: 'ZZ101', prerequisite_code: 'ZZ103' }] : COURSES_IN_COHORT(sql));
    const { service, query } = adminService({ rows });
    const failure = await service.setPrerequisites(CALLER, PROGRAM, COHORT, 'ZZ103', set(['ZZ101'])).catch((error: unknown) => error);
    expect(failure).toMatchObject({ status: 400 });
    expect(JSON.stringify((failure as { getResponse(): unknown }).getResponse())).toContain('ZZ103 → ZZ101 → ZZ103');
    expect(writesOf(query)).toEqual([]);
  });

  it('clears the recorded prerequisites, leaving the course as "not recorded"', async () => {
    const { service, query } = adminService();
    await expect(service.clearPrerequisites(CALLER, PROGRAM, COHORT, 'zz103')).resolves.toEqual({ courseCode: 'ZZ103', prerequisites: null });
    expect(query).toHaveBeenCalledWith(expect.stringContaining('DELETE FROM "course_prerequisite_lists"'), [COHORT, 'ZZ103']);
  });
});

describe('CurriculumAdminService offering terms', () => {
  const set = (terms: number[]) => ({ terms }) as SetOfferingTermsDto;

  it('replaces the offering terms of a course of the cohort, sorted', async () => {
    const { service, query } = adminService({ rows: COURSES_IN_COHORT });
    await expect(service.setOfferingTerms(CALLER, PROGRAM, COHORT, 'zz101', set([3, 1, 2]))).resolves.toEqual({ courseCode: 'ZZ101', terms: [1, 2, 3] });
    expect(query).toHaveBeenLastCalledWith(expect.stringContaining('unnest'), [COHORT, 'ZZ101', [1, 2, 3]]);
  });

  it('answers 404 for a course outside the cohort, writing nothing', async () => {
    const { service, query } = adminService({ rows: COURSES_IN_COHORT });
    await expect(service.setOfferingTerms(CALLER, PROGRAM, COHORT, 'ZZ999', set([1]))).rejects.toMatchObject({ status: 404 });
    expect(writesOf(query)).toEqual([]);
  });

  it('clears the offering terms, leaving the course as "not recorded"', async () => {
    const { service, query } = adminService();
    await expect(service.clearOfferingTerms(CALLER, PROGRAM, COHORT, 'zz101')).resolves.toEqual({ courseCode: 'ZZ101', terms: null });
    expect(query).toHaveBeenCalledWith(expect.stringContaining('DELETE FROM "course_offering_terms"'), [COHORT, 'ZZ101']);
  });
});
