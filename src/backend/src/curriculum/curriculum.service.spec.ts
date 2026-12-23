import { NotFoundException } from '@nestjs/common';
import type { DataSource, EntityManager, ObjectLiteral, Repository } from 'typeorm';
import { describe, expect, it, vi } from 'vitest';
import { Course } from './course.entity.js';
import type { CourseRules } from './curriculum-rules.js';
import type { CurriculumRulesReader } from './curriculum-rules.reader.js';
import { CurriculumController } from './curriculum.controller.js';
import { Curriculum } from './curriculum.entity.js';
import { CurriculumService } from './curriculum.service.js';
import type { Program } from './program.entity.js';
import { RequirementGroup, type RequirementGroupCourse } from './requirement-group.entity.js';
import { seedCurricula } from './seed-curricula.js';

const course = (code: string, credits = 4): Course =>
  ({ code, nameVi: `Học phần ${code}`, nameEn: null, credits, theoryPeriods: 45, labPeriods: null, exercisePeriods: 0, projectPeriods: 0 }) as Course;

const program = { id: 'p1', code: 'ZZ', nameVi: 'Chương trình thử', nameEn: 'Test program', faculty: null } as Program;

const ENGLISH_NAMES: Readonly<Record<string, string>> = { 'Bắt buộc': 'Compulsory' };

const group = (id: string, name: string, kind: 'compulsory' | 'elective', codes: string[]): RequirementGroup =>
  ({
    id,
    name,
    nameEn: ENGLISH_NAMES[name] ?? null,
    kind,
    creditsTotal: kind === 'compulsory' ? 8 : null,
    creditsTotalMin: kind === 'elective' ? 4 : null,
    officialNotes: null,
    officialNotesEn: null,
    courseLinks: codes.map((code) => ({ courseCode: code, course: course(code) })),
  }) as unknown as RequirementGroup;

const curriculum = {
  id: 'c1',
  code: 'ZZ2030',
  program,
  cohortYear: 2030,
  nameVi: 'Chương trình đào tạo thử',
  nameEn: null,
  language: 'en',
  totalCreditsMin: 12,
  requirementGroups: [group('g2', 'Tự chọn', 'elective', ['ZZ003', 'ZZ001']), group('g1', 'Bắt buộc', 'compulsory', ['ZZ002', 'ZZ001'])],
} as unknown as Curriculum;

function service(overrides: { curriculum?: Curriculum | null; course?: Course | null; links?: RequirementGroupCourse[]; rules?: CourseRules; options?: Map<string, string[][]> } = {}) {
  const repo = <T extends ObjectLiteral>(methods: Record<string, unknown>) => methods as unknown as Repository<T>;
  const findOne = vi.fn().mockResolvedValue(overrides.curriculum === undefined ? curriculum : overrides.curriculum);
  const findOneBy = vi.fn().mockResolvedValue(overrides.course === undefined ? course('ZZ001') : overrides.course);
  const programs = repo<Program>({
    find: vi.fn().mockResolvedValue([
      { ...program, code: 'ZZB', curriculums: [{ cohortYear: 2031, offered: true }, { cohortYear: 2030, offered: false }] },
      { ...program, code: 'ZZA', curriculums: [] },
    ]),
  });
  const links = repo<RequirementGroupCourse>({ find: vi.fn().mockResolvedValue(overrides.links ?? []) });
  const courseRules = vi.fn().mockResolvedValue(overrides.rules ?? { prerequisites: new Map(), offeringTerms: new Map(), registrationRules: new Map() });
  const groupOptions = vi.fn().mockResolvedValue(overrides.options ?? new Map());
  return {
    findOne,
    findOneBy,
    courseRules,
    groupOptions,
    svc: new CurriculumService(programs, repo<Curriculum>({ findOne }), repo<Course>({ findOneBy }), repo<RequirementGroup>({}), links, { courseRules, groupOptions } as unknown as CurriculumRulesReader),
  };
}

describe('CurriculumService', () => {
  it('lists programs by code with their cohorts oldest first, and the ones offered to students (#427)', async () => {
    const programs = await service().svc.listPrograms();
    expect(programs.map((p) => [p.code, p.cohortYears, p.offeredCohortYears])).toEqual([
      ['ZZA', [], []],
      ['ZZB', [2030, 2031], [2031]],
    ]);
    expect(programs[0]).toEqual({ code: 'ZZA', nameVi: 'Chương trình thử', nameEn: 'Test program', faculty: null, cohortYears: [], offeredCohortYears: [] });
  });

  it('returns a curriculum with its groups by name and each group’s courses by code', async () => {
    const { svc, findOne } = service();
    const result = await svc.getCurriculum('ZZ', 2030);
    expect(findOne).toHaveBeenCalledWith(expect.objectContaining({ where: { cohortYear: 2030, program: { code: 'ZZ' } } }));
    expect(result.program).toEqual({ code: 'ZZ', nameVi: 'Chương trình thử', nameEn: 'Test program', faculty: null });
    expect(result.requirementGroups.map((g) => [g.name, g.nameEn, g.kind, g.creditsTotal, g.creditsTotalMin, g.courses.map((c) => c.code)])).toEqual([
      ['Bắt buộc', 'Compulsory', 'compulsory', 8, null, ['ZZ001', 'ZZ002']],
      ['Tự chọn', null, 'elective', null, 4, ['ZZ001', 'ZZ003']],
    ]);
    expect(result.requirementGroups[0]!.courses[0]).toEqual({
      code: 'ZZ001',
      nameVi: 'Học phần ZZ001',
      nameEn: null,
      credits: 4,
      theoryPeriods: 45,
      labPeriods: null,
      exercisePeriods: 0,
      projectPeriods: 0,
      prerequisites: null,
      offeringTerms: null,
      registrationRule: null,
    });
  });

  it('reads prerequisites, offering terms and registration rules nothing recorded as null, never as none, and options as none', async () => {
    const result = await service().svc.getCurriculum('ZZ', 2030);
    const courses = result.requirementGroups.flatMap((g) => g.courses);
    expect(courses.every((c) => c.prerequisites === null && c.offeringTerms === null && c.registrationRule === null)).toBe(true);
    expect(result.requirementGroups.map((g) => g.options)).toEqual([[], []]);
  });

  it('serves the registration rules and group options recorded for this curriculum (ADR 0022)', async () => {
    const rule = { earliest: { yearOfStudy: 4, number: 2 as const }, creditMinimum: { credits: 140, from: { year: 2026, number: 1 as const } }, isInternship: false, directlyAfter: 'CS469' };
    const rules: CourseRules = { prerequisites: new Map(), offeringTerms: new Map(), registrationRules: new Map([['ZZ003', rule]]) };
    const { svc, groupOptions } = service({ rules, options: new Map([['g2', [['ZZ001'], ['ZZ003']]]]) });
    const result = await svc.getCurriculum('ZZ', 2030);
    expect(groupOptions).toHaveBeenCalledWith(curriculum.requirementGroups);
    expect(result.requirementGroups.map((g) => [g.name, g.options])).toEqual([
      ['Bắt buộc', []],
      ['Tự chọn', [['ZZ001'], ['ZZ003']]],
    ]);
    expect(result.requirementGroups[1]!.courses.map((c) => [c.code, c.registrationRule])).toEqual([
      ['ZZ001', null],
      ['ZZ003', rule],
    ]);
  });

  it('serves the rules recorded for this curriculum, in every group the course sits in', async () => {
    const rules: CourseRules = { prerequisites: new Map([['ZZ001', []], ['ZZ002', ['ZZ001']]]), offeringTerms: new Map([['ZZ002', [1, 3]]]), registrationRules: new Map() };
    const { svc, courseRules } = service({ rules });
    const result = await svc.getCurriculum('ZZ', 2030);
    expect(courseRules).toHaveBeenCalledWith('c1');
    const rows = result.requirementGroups.flatMap((g) => g.courses.map((c) => [g.name, c.code, c.prerequisites, c.offeringTerms]));
    expect(rows).toEqual([
      ['Bắt buộc', 'ZZ001', [], null],
      ['Bắt buộc', 'ZZ002', ['ZZ001'], [1, 3]],
      ['Tự chọn', 'ZZ001', [], null],
      ['Tự chọn', 'ZZ003', null, null],
    ]);
  });

  it('answers null, then 404, for an unknown curriculum', async () => {
    const { svc } = service({ curriculum: null });
    await expect(svc.findCurriculum('ZZ', 1999)).resolves.toBeNull();
    await expect(svc.getCurriculum('ZZ', 1999)).rejects.toBeInstanceOf(NotFoundException);
  });

  it('never queries for a cohort that is not an integer', async () => {
    const { svc, findOne } = service();
    await expect(svc.findCurriculum('ZZ', 2030.5)).resolves.toBeNull();
    expect(findOne).not.toHaveBeenCalled();
  });

  it('returns a course with its memberships by program, cohort, then group', async () => {
    const membership = (programCode: string, cohortYear: number, id: string, name: string) =>
      ({
        requirementGroup: { id, name, kind: 'elective', curriculum: { code: `${programCode}${cohortYear}`, cohortYear, program: { code: programCode } } },
      }) as unknown as RequirementGroupCourse;
    const { svc } = service({
      links: [membership('ZZB', 2030, 'g3', 'A'), membership('ZZA', 2031, 'g2', 'B'), membership('ZZA', 2030, 'g4', 'C'), membership('ZZA', 2031, 'g1', 'A')],
    });
    const result = await svc.getCourse('ZZ001');
    expect(result.code).toBe('ZZ001');
    expect(result.memberships.map((m) => m.requirementGroupId)).toEqual(['g4', 'g1', 'g2', 'g3']);
    expect(result.memberships[0]).toEqual({
      programCode: 'ZZA',
      cohortYear: 2030,
      curriculumCode: 'ZZA2030',
      requirementGroupId: 'g4',
      requirementGroupName: 'C',
      kind: 'elective',
    });
  });

  it('gives 404 for an unknown course and does not query a malformed code', async () => {
    const unknown = service({ course: null });
    await expect(unknown.svc.getCourse('ZZ999')).rejects.toBeInstanceOf(NotFoundException);
    const malformed = service();
    await expect(malformed.svc.findCourse('csc10001')).resolves.toBeNull();
    await expect(malformed.svc.findCourse('CSC.10001')).resolves.toBeNull();
    expect(malformed.findOneBy).not.toHaveBeenCalled();
  });
});

describe('CurriculumService bulk reads for plans', () => {
  const repo = <T extends ObjectLiteral>(methods: Record<string, unknown>) => methods as unknown as Repository<T>;
  function bulk(found: { curriculum?: Partial<Curriculum> | null; courses?: Course[]; groups?: { id: string }[] } = {}) {
    const findOne = vi.fn().mockResolvedValue(found.curriculum === undefined ? { id: 'c1' } : found.curriculum);
    const find = vi.fn().mockResolvedValue(found.courses ?? []);
    const findGroups = vi.fn().mockResolvedValue(found.groups ?? [{ id: 'g1' }, { id: 'g2' }]);
    const svc = new CurriculumService(repo<Program>({}), repo<Curriculum>({ findOne }), repo<Course>({ find }), repo<RequirementGroup>({ find: findGroups }), repo<RequirementGroupCourse>({}), {} as CurriculumRulesReader);
    return { svc, findOne, find, findGroups };
  }

  it('finds the id of a cohort’s curriculum, or null', async () => {
    await expect(bulk().svc.findCurriculumId('ZZ', 2030)).resolves.toBe('c1');
    await expect(bulk({ curriculum: null }).svc.findCurriculumId('ZZ', 2030)).resolves.toBeNull();
    const { svc, findOne } = bulk();
    await expect(svc.findCurriculumId('ZZ', 2030.5)).resolves.toBeNull();
    expect(findOne).not.toHaveBeenCalled();
  });

  it('gives the catalog name and credits of the codes it has, in one query, never asking about a malformed or repeated code', async () => {
    const { svc, find } = bulk({ courses: [{ ...course('ZZ001', 3), nameEn: 'Test course' }] });
    expect(await svc.catalogCourses(['ZZ001', 'ZZ002', 'ZZ001', 'zz003'])).toEqual(new Map([['ZZ001', { nameVi: 'Học phần ZZ001', nameEn: 'Test course', credits: 3 }]]));
    expect(find).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(find.mock.calls[0]![0].where.code)).toContain('["ZZ001","ZZ002"]');
    const none = bulk();
    expect(await none.svc.catalogCourses(['bad code'])).toEqual(new Map());
    expect(none.find).not.toHaveBeenCalled();
  });

  it('names a curriculum, its program and its requirement groups, or answers null', async () => {
    const labels = await bulk({ curriculum }).svc.curriculumLabels('c1');
    expect(labels).toEqual({
      code: 'ZZ2030',
      cohortYear: 2030,
      nameVi: 'Chương trình đào tạo thử',
      nameEn: null,
      program: { code: 'ZZ', nameVi: 'Chương trình thử', nameEn: 'Test program' },
      groupNames: new Map([
        ['g2', { name: 'Tự chọn', nameEn: null }],
        ['g1', { name: 'Bắt buộc', nameEn: 'Compulsory' }],
      ]),
    });
    await expect(bulk({ curriculum: null }).svc.curriculumLabels('c9')).resolves.toBeNull();
  });

  it('lists the requirement group ids of a curriculum, none for an unknown one', async () => {
    const { svc, findGroups } = bulk();
    expect(await svc.requirementGroupIds('c1')).toEqual(new Set(['g1', 'g2']));
    expect(findGroups).toHaveBeenCalledWith({ select: { id: true }, where: { curriculumId: 'c1' } });
    expect(await bulk({ groups: [] }).svc.requirementGroupIds('c9')).toEqual(new Set());
  });

  it('uses the transaction EntityManager when given to catalogCourses and requirementGroupIds, holding the courses and groups it finds against a delete', async () => {
    const { svc, find, findGroups } = bulk();
    const txFind = vi.fn().mockResolvedValue([course('ZZ001', 4)]);
    const txFindGroups = vi.fn().mockResolvedValue([{ id: 'g9' }]);
    const manager = {
      getRepository: vi.fn((entity: unknown) => (entity === Course ? { find: txFind } : entity === RequirementGroup ? { find: txFindGroups } : {})),
    } as unknown as EntityManager;

    expect(await svc.catalogCourses(['ZZ001'], manager)).toEqual(new Map([['ZZ001', { nameVi: 'Học phần ZZ001', nameEn: null, credits: 4 }]]));
    expect(await svc.requirementGroupIds('c1', manager)).toEqual(new Set(['g9']));
    expect(find).not.toHaveBeenCalled();
    expect(findGroups).not.toHaveBeenCalled();
    expect(txFind).toHaveBeenCalledOnce();
    expect(txFind).toHaveBeenCalledWith(expect.objectContaining({ lock: { mode: 'for_key_share' } }));
    expect(txFindGroups).toHaveBeenCalledOnce();
    expect(txFindGroups).toHaveBeenCalledWith({ select: { id: true }, where: { curriculumId: 'c1' }, lock: { mode: 'for_key_share' } });
  });
});

describe('seedCurricula', () => {
  it('acquires ADMIN_WRITE_LOCK at the start of its transaction', async () => {
    const calls: [string, unknown[] | undefined][] = [];
    const em = {
      query: vi.fn(async (sql: string, params?: unknown[]) => {
        calls.push([sql, params]);
        return [];
      }),
    };
    const dataSource = { transaction: vi.fn((work: (m: typeof em) => unknown) => work(em)) } as unknown as DataSource;
    await seedCurricula(dataSource, [], []);
    expect(calls[0]).toEqual(['SELECT pg_advisory_xact_lock($1)', [11_012_001]]);
  });
});

describe('CurriculumController', () => {
  it('answers 404 for a cohort that is not a 4-digit year, without asking the service', async () => {
    const getCurriculum = vi.fn();
    const controller = new CurriculumController({ getCurriculum } as unknown as CurriculumService);
    for (const cohort of ['abc', '24', '20245', '2024.0', ' 2024']) {
      expect(() => controller.getCurriculum('ZZ', cohort)).toThrow(NotFoundException);
    }
    expect(getCurriculum).not.toHaveBeenCalled();
  });

  it('passes a 4-digit cohort to the service as a number', async () => {
    const getCurriculum = vi.fn().mockResolvedValue({});
    const controller = new CurriculumController({ getCurriculum } as unknown as CurriculumService);
    await controller.getCurriculum('ZZ', '2030');
    expect(getCurriculum).toHaveBeenCalledWith('ZZ', 2030);
  });
});
