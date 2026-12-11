import { describe, expect, it, vi } from 'vitest';
import type { CreateCourseDto, UpdateCourseDto } from './catalog-admin.dto.js';
import { CatalogAdminService, courseChange, newCourseValues, impactVersion, type CourseValues } from './catalog-admin.service.js';
import { fakeWrites } from './testing/fake-admin-write.js';

const CALLER = '00000000-0000-4000-8000-0000000000aa';
const stored: CourseValues = { nameVi: 'Học phần ZZ', nameEn: 'Course ZZ', credits: 4, theoryPeriods: 30, labPeriods: 0, exercisePeriods: 0, projectPeriods: 0 };
const AFFECTED = { curriculum_id: 'c1', curriculum_code: 'ZZ2024', program_code: 'ZZ', cohort_year: 2024 };

function catalogService(options: { course?: unknown; exists?: boolean; affected?: object[]; counts?: Record<string, number> } = {}) {
  const course = options.course === undefined ? { code: 'ZZ101', ...stored } : options.course;
  const repo = {
    existsBy: vi.fn().mockResolvedValue(options.exists ?? false),
    findOne: vi.fn().mockResolvedValue(options.exists ? { code: 'ZZ101' } : null),
    findOneBy: vi.fn().mockResolvedValue(course),
    findOneByOrFail: vi.fn().mockResolvedValue({ code: 'ZZ101', ...stored }),
    insert: vi.fn().mockResolvedValue(undefined),
    update: vi.fn().mockResolvedValue(undefined),
    delete: vi.fn().mockResolvedValue(undefined),
  };
  const query = vi.fn(async (sql: string) => {
    if (sql.includes('FROM "requirement_group_courses"')) return options.affected ?? [];
    const [, table = '', column = ''] = /FROM "(\w+)" WHERE "(\w+)"/.exec(sql) ?? [];
    return [{ n: options.counts?.[`${table}.${column}`] ?? options.counts?.[table] ?? 0 }];
  });
  const writes = fakeWrites({ getRepository: () => repo, query });
  return { service: new CatalogAdminService(writes.service), repo, query, writes };
}

const create = { code: ' zz101 ', nameVi: 'Học phần ZZ', credits: 4 } as CreateCourseDto;

describe('CatalogAdminService.createCourse', () => {
  it('inserts a course under its canonical code, with the periods defaulting to zero', async () => {
    const { service, repo, writes } = catalogService();
    await expect(service.createCourse(CALLER, create)).resolves.toMatchObject({ code: 'ZZ101' });
    expect(repo.insert).toHaveBeenCalledWith({ code: 'ZZ101', nameVi: 'Học phần ZZ', nameEn: null, credits: 4, theoryPeriods: 0, labPeriods: 0, exercisePeriods: 0, projectPeriods: 0 });
    expect(writes.run).toHaveBeenCalledWith(CALLER, { permission: 'catalog_maintainer' }, expect.any(Function));
  });

  it('answers 409 for a code the catalog already has, inserting nothing', async () => {
    const { service, repo } = catalogService({ exists: true });
    await expect(service.createCourse(CALLER, create)).rejects.toMatchObject({ status: 409 });
    expect(repo.insert).not.toHaveBeenCalled();
  });

  it('answers 400 for a malformed code before any write', async () => {
    const { service, writes } = catalogService();
    expect(() => service.createCourse(CALLER, { ...create, code: 'no way' })).toThrow(expect.objectContaining({ status: 400 }));
    expect(writes.run).not.toHaveBeenCalled();
  });
});

describe('CatalogAdminService.updateCourse', () => {
  const update = (dto: Partial<UpdateCourseDto>) => dto as UpdateCourseDto;

  it('answers 404 for a course the catalog does not have', async () => {
    const { service } = catalogService({ course: null });
    await expect(service.updateCourse(CALLER, 'zz101', update({ credits: 3 }))).rejects.toMatchObject({ status: 404 });
  });

  it('returns the course untouched when nothing changes, asking nothing about its curricula', async () => {
    const { service, repo, query } = catalogService();
    await expect(service.updateCourse(CALLER, 'zz101', update({ credits: 4 }))).resolves.toMatchObject({ code: 'ZZ101' });
    expect(repo.update).not.toHaveBeenCalled();
    expect(query).not.toHaveBeenCalled();
  });

  it('saves a change to a course no curriculum links, without a confirmation', async () => {
    const { service, repo } = catalogService();
    await service.updateCourse(CALLER, 'zz101', update({ credits: 3 }));
    expect(repo.update).toHaveBeenCalledWith({ code: 'ZZ101' }, { credits: 3 });
  });

  it('asks for confirmation of a change to a shared course, listing its curricula, saving nothing', async () => {
    const { service, repo } = catalogService({ affected: [AFFECTED] });
    const failure = await service.updateCourse(CALLER, 'zz101', update({ credits: 3 })).catch((error: unknown) => error);
    expect(failure).toMatchObject({ status: 409 });
    expect(JSON.stringify((failure as { getResponse(): unknown }).getResponse())).toContain('ZZ2024');
    expect(repo.update).not.toHaveBeenCalled();
  });

  it('saves a change to a shared course once the review version is sent back', async () => {
    const affected = [AFFECTED];
    const { service, repo } = catalogService({ affected });
    const reviewVersion = impactVersion('ZZ101', stored, { ...stored, credits: 3 }, [{ curriculumId: 'c1', curriculumCode: 'ZZ2024', programCode: 'ZZ', cohortYear: 2024 }]);
    await service.updateCourse(CALLER, 'zz101', update({ credits: 3, confirmImpact: reviewVersion }));
    expect(repo.update).toHaveBeenCalledWith({ code: 'ZZ101' }, { credits: 3 });
  });

  it('refuses a stale review version with 409, saving nothing', async () => {
    const { service, repo } = catalogService({ affected: [AFFECTED] });
    await expect(service.updateCourse(CALLER, 'zz101', update({ credits: 3, confirmImpact: 'stale' }))).rejects.toMatchObject({ status: 409 });
    expect(repo.update).not.toHaveBeenCalled();
  });
});

describe('CatalogAdminService.deleteCourse', () => {
  it('deletes a course nothing references', async () => {
    const { service, repo } = catalogService({ exists: true });
    await expect(service.deleteCourse(CALLER, 'zz101')).resolves.toBeUndefined();
    expect(repo.delete).toHaveBeenCalledWith({ code: 'ZZ101' });
  });

  it('locks the course row before counting what names it, so a plan save checking the catalog waits or is waited for', async () => {
    const { service, repo } = catalogService({ exists: true });
    await service.deleteCourse(CALLER, 'zz101');
    expect(repo.findOne).toHaveBeenCalledWith(expect.objectContaining({ where: { code: 'ZZ101' }, lock: { mode: 'pessimistic_write' } }));
  });

  it('answers 404 for a course the catalog does not have', async () => {
    const { service, repo } = catalogService({ exists: false });
    await expect(service.deleteCourse(CALLER, 'zz101')).rejects.toMatchObject({ status: 404 });
    expect(repo.delete).not.toHaveBeenCalled();
  });

  it('refuses a course a curriculum links or other rows name, listing each reference, deleting nothing', async () => {
    const { service, repo } = catalogService({ exists: true, affected: [AFFECTED], counts: { transcript_rows: 2, plan_placements: 1 } });
    const failure = await service.deleteCourse(CALLER, 'zz101').catch((error: unknown) => error);
    expect(failure).toMatchObject({ status: 409 });
    const body = JSON.stringify((failure as { getResponse(): unknown }).getResponse());
    expect(body).toContain('linked in ZZ2024');
    expect(body).toContain('2 transcript rows name it');
    expect(body).toContain('1 saved plans place it');
    expect(repo.delete).not.toHaveBeenCalled();
  });

  it('refuses a course a registration rule or a group option names, counting each (#449)', async () => {
    const { service, repo } = catalogService({ exists: true, counts: { 'course_registration_rules.course_code': 2, requirement_group_option_courses: 1 } });
    const failure = await service.deleteCourse(CALLER, 'zz101').catch((error: unknown) => error);
    expect(failure).toMatchObject({ status: 409 });
    expect((failure as { getResponse(): { references: string[] } }).getResponse().references).toEqual(['2 registration-rule rows name it', '1 group-option rows name it']);
    expect(repo.delete).not.toHaveBeenCalled();
  });

  it('refuses a course another course must be registered right after, counting those rules (#449)', async () => {
    const { service, repo } = catalogService({ exists: true, counts: { 'course_registration_rules.directly_after_course_code': 2 } });
    const failure = await service.deleteCourse(CALLER, 'zz101').catch((error: unknown) => error);
    expect(failure).toMatchObject({ status: 409 });
    expect((failure as { getResponse(): { references: string[] } }).getResponse().references).toEqual(['2 registration rules place a course right after it']);
    expect(repo.delete).not.toHaveBeenCalled();
  });
});

describe('course values', () => {
  it('builds a new course with blank English name as null and every period defaulting to zero', () => {
    expect(newCourseValues({ nameVi: 'A', nameEn: '  ', credits: 2 } as CreateCourseDto)).toEqual({ nameVi: 'A', nameEn: null, credits: 2, theoryPeriods: 0, labPeriods: 0, exercisePeriods: 0, projectPeriods: 0 });
  });

  it('lists only the changed fields and the values they would take', () => {
    const change = courseChange(stored, { credits: 3, nameEn: ' ', theoryPeriods: 30 });
    expect(change.changed).toEqual(['nameEn', 'credits']);
    expect(change.proposed).toEqual({ ...stored, nameEn: null, credits: 3 });
  });

  it('changes nothing when every sent value equals the stored one', () => {
    expect(courseChange(stored, { ...stored }).changed).toEqual([]);
  });

  it('gives a different review version for a different change or a different set of curricula', () => {
    const one = [{ curriculumId: 'c1', curriculumCode: 'A', programCode: 'P', cohortYear: 2024 }];
    const base = impactVersion('ZZ101', stored, { ...stored, credits: 3 }, one);
    expect(impactVersion('ZZ101', stored, { ...stored, credits: 3 }, one)).toBe(base);
    expect(impactVersion('ZZ101', stored, { ...stored, credits: 2 }, one)).not.toBe(base);
    expect(impactVersion('ZZ101', stored, { ...stored, credits: 3 }, [])).not.toBe(base);
  });
});
