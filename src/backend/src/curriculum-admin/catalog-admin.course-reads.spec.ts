import { describe, expect, it, vi } from 'vitest';
import type { CreateCourseDto, UpdateCourseDto } from './catalog-admin.dto.js';
import { CatalogAdminService, type CourseValues } from './catalog-admin.service.js';
import { fakeWrites } from './testing/fake-admin-write.js';

const CALLER = '00000000-0000-4000-8000-0000000000aa';
const VALUES: CourseValues = { nameVi: 'Học phần ZZ', nameEn: null, credits: 4, theoryPeriods: 0, labPeriods: 0, exercisePeriods: 0, projectPeriods: 0 };

type StoredCourse = CourseValues & { code: string };

const matches = (course: StoredCourse, where: Partial<StoredCourse>) => Object.entries(where).every(([key, value]) => course[key as keyof StoredCourse] === value);

function catalogOf(courses: StoredCourse[]) {
  const rows = courses.map((course) => ({ ...course }));
  const first = (where: Partial<StoredCourse>) => rows.find((course) => matches(course, where)) ?? null;
  const repo = {
    existsBy: vi.fn(async (where: Partial<StoredCourse>) => first(where) !== null),
    findOneBy: vi.fn(async (where: Partial<StoredCourse>) => first(where)),
    findOneByOrFail: vi.fn(async (where: Partial<StoredCourse>) => first(where) ?? Promise.reject(new Error('not found'))),
    insert: vi.fn(async (course: StoredCourse) => void rows.push({ ...course })),
    update: vi.fn(async (where: Partial<StoredCourse>, values: Partial<CourseValues>) => rows.filter((course) => matches(course, where)).forEach((course) => Object.assign(course, values))),
  };
  const writes = fakeWrites({ getRepository: () => repo, query: vi.fn(async () => []) });
  return { service: new CatalogAdminService(writes.service), repo };
}

describe('CatalogAdminService reads the course it was asked about', () => {
  it('answers a created course with that course, not another one of the catalog', async () => {
    const { service } = catalogOf([{ code: 'ZZ100', ...VALUES, nameVi: 'Học phần trước' }]);
    await expect(service.createCourse(CALLER, { code: 'zz101', nameVi: 'Học phần mới', credits: 3 } as CreateCourseDto)).resolves.toMatchObject({ code: 'ZZ101', nameVi: 'Học phần mới', credits: 3 });
  });

  it('compares an update with the stored values of the course named in the route', async () => {
    const { service, repo } = catalogOf([
      { code: 'ZZ100', ...VALUES, credits: 3 },
      { code: 'ZZ101', ...VALUES, credits: 4 },
    ]);
    await expect(service.updateCourse(CALLER, 'zz101', { credits: 3 } as UpdateCourseDto)).resolves.toMatchObject({ code: 'ZZ101', credits: 3 });
    expect(repo.update).toHaveBeenCalledWith({ code: 'ZZ101' }, { credits: 3 });
  });

  it('names the code field of a malformed course code on creation', () => {
    const { service } = catalogOf([]);
    expect(() => service.createCourse(CALLER, { code: 'no way', nameVi: 'Học phần', credits: 3 } as CreateCourseDto)).toThrow(
      expect.objectContaining({ response: expect.objectContaining({ fieldErrors: [expect.objectContaining({ field: 'code', rule: 'isCourseCode' })] }) }),
    );
  });
});

function deletableCatalog(counts: Record<string, number>) {
  const repo = { existsBy: vi.fn(async () => true), findOne: vi.fn(async () => ({ code: 'ZZ101' })), delete: vi.fn(async () => undefined) };
  const query = vi.fn(async (sql: string) => {
    if (sql.includes('FROM "requirement_group_courses"')) return [];
    const [, table = '', column = ''] = /FROM "(\w+)" WHERE "(\w+)"/.exec(sql) ?? [];
    return [{ n: counts[`${table}.${column}`] ?? 0 }];
  });
  const writes = fakeWrites({ getRepository: () => repo, query });
  return { service: new CatalogAdminService(writes.service), repo, writes };
}

describe('CatalogAdminService.deleteCourse', () => {
  it('deletes a course under the catalog maintainer permission', async () => {
    const { service, repo, writes } = deletableCatalog({});
    await service.deleteCourse(CALLER, 'zz101');
    expect(writes.run).toHaveBeenCalledWith(CALLER, { permission: 'catalog_maintainer' }, expect.any(Function));
    expect(repo.delete).toHaveBeenCalledWith({ code: 'ZZ101' });
  });

  it('names what each kind of row that still uses the course is', async () => {
    const { service, repo } = deletableCatalog({
      'course_prerequisite_lists.course_code': 1,
      'course_prerequisites.prerequisite_code': 2,
      'course_offering_terms.course_code': 3,
      'transcript_rows.course_code': 4,
      'plan_placements.course_code': 5,
      'course_registration_rules.course_code': 6,
      'course_registration_rules.directly_after_course_code': 7,
      'requirement_group_option_courses.course_code': 8,
    });
    const failure = await service.deleteCourse(CALLER, 'zz101').then(
      () => null,
      (error: unknown) => error as { getResponse(): { code: string; references: string[] } },
    );
    expect(failure?.getResponse()).toMatchObject({
      code: 'referenced_item',
      references: [
        '1 curricula record its prerequisites',
        '2 courses require it',
        '3 offering-term rows name it',
        '4 transcript rows name it',
        '5 saved plans place it',
        '6 registration-rule rows name it',
        '7 registration rules place a course right after it',
        '8 group-option rows name it',
      ],
    });
    expect(repo.delete).not.toHaveBeenCalled();
  });
});
