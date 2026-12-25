import { describe, expect, it, vi } from 'vitest';
import type { CatalogColumn, CsvRow } from './csv-file.js';
import { impactVersion } from './catalog-admin.service.js';
import { CsvImportService, catalogReviewVersion, checkCatalogRow, linksReviewVersion } from './csv-import.service.js';
import { Logger } from '@nestjs/common';
import { CATALOG_COURSES_HEADER } from './csv-file.js';
import type { CatalogAdminService } from './catalog-admin.service.js';
import type { CurriculumAdminService } from './curriculum-admin.service.js';
import type { ImportConfirmRequestDto, ImportPreviewRequestDto } from './csv-import.dto.js';
import { fakeWrites } from './testing/fake-admin-write.js';
import { MAX_INTEGER } from '../common/column-limits.js';
import { wholeNumberOrText } from './catalog-admin.dto.js';

const row = (values: Partial<Record<CatalogColumn, string>>): CsvRow<CatalogColumn> => ({
  record: 2,
  values: { code: 'ZZ101', name_vi: 'Học phần thử', name_en: '', credits: '4', theory_periods: '', lab_periods: '', exercise_periods: '', project_periods: '', ...values },
});
const errorsOf = async (values: Partial<Record<CatalogColumn, string>>) => (await checkCatalogRow(row(values))).errors.map((e) => [e.field, e.message]);
const rulesOf = async (values: Partial<Record<CatalogColumn, string>>) => (await checkCatalogRow(row(values))).errors.map((e) => [e.rule, e.values]);

describe('wholeNumberOrText', () => {
  it('turns digits into a number and leaves everything else as text for the validator to refuse', () => {
    expect([wholeNumberOrText('4'), wholeNumberOrText('0'), wholeNumberOrText('030')]).toEqual([4, 0, 30]);
    for (const text of ['3.0', '1e2', '+3', '-1', '0x10', '4 ', ' 4', '4,0', '٤', 'four', '']) expect(wholeNumberOrText(text)).toBe(text);
  });
});

describe('checkCatalogRow', () => {
  it('normalizes a valid row: canonical code, null for a blank English name, null for a blank period count', async () => {
    expect(await checkCatalogRow(row({ code: 'zz101', theory_periods: '30' }))).toEqual({
      code: 'ZZ101',
      values: { nameVi: 'Học phần thử', nameEn: null, credits: 4, theoryPeriods: 30, labPeriods: null, exercisePeriods: null, projectPeriods: null },
      errors: [],
    });
    expect((await checkCatalogRow(row({ name_en: 'Trial Course' }))).values?.nameEn).toBe('Trial Course');
  });

  it('reads an empty cell of every period column as null and a written 0 as 0', async () => {
    const values = (await checkCatalogRow(row({}))).values;
    expect([values?.theoryPeriods, values?.labPeriods, values?.exercisePeriods, values?.projectPeriods]).toEqual([null, null, null, null]);
    const zeros = (await checkCatalogRow(row({ theory_periods: '0', lab_periods: '0', exercise_periods: '0', project_periods: '0' }))).values;
    expect([zeros?.theoryPeriods, zeros?.labPeriods, zeros?.exercisePeriods, zeros?.projectPeriods]).toEqual([0, 0, 0, 0]);
    const mixed = (await checkCatalogRow(row({ theory_periods: '45', lab_periods: '30', project_periods: '0' }))).values;
    expect([mixed?.theoryPeriods, mixed?.labPeriods, mixed?.exercisePeriods, mixed?.projectPeriods]).toEqual([45, 30, null, 0]);
  });

  it('refuses a number that is not a whole number, in the words of manual entry', async () => {
    for (const credits of ['3.0', '1e2', '+3', '0x10', 'four', '-2']) {
      expect(await errorsOf({ credits })).toEqual([
        ['credits', 'must not be less than 1'],
        ['credits', 'must be an integer number'],
      ]);
      expect(await rulesOf({ credits })).toEqual([
        ['min', { min: 1 }],
        ['isInt', {}],
      ]);
    }
    expect(await errorsOf({ credits: '0' })).toEqual([['credits', 'must not be less than 1']]);
    expect(await errorsOf({ lab_periods: '1.5' })).toEqual([
      ['lab_periods', 'must not be less than 0'],
      ['lab_periods', 'must be an integer number'],
    ]);
    expect(await rulesOf({ project_periods: String(MAX_INTEGER + 1) })).toEqual([['storableInteger', { max: MAX_INTEGER }]]);
    expect(await errorsOf({ project_periods: String(MAX_INTEGER + 1) })).toEqual([['project_periods', `must not be greater than ${MAX_INTEGER}`]]);
    expect(await errorsOf({ credits: '9'.repeat(30) })).toEqual([['credits', `must not be greater than ${MAX_INTEGER}`]]);
    expect(await errorsOf({ credits: '9'.repeat(400) })).toEqual([['credits', 'must be an integer number']]);
    expect(await errorsOf({ credits: String(MAX_INTEGER) })).toEqual([]);
  });

  it('refuses a missing code, name or credit count through the same validation, with no check of its own', async () => {
    expect(await errorsOf({ code: '', name_vi: '', credits: '' })).toEqual([
      ['code', '"" is not a course code (letters A-Z and digits, 2 to 20)'],
      ['name_vi', 'should not be empty'],
      ['credits', 'must not be less than 1'],
      ['credits', 'must be an integer number'],
    ]);
    expect(await rulesOf({ code: '', name_vi: '' })).toEqual([
      ['isCourseCode', { value: '' }],
      ['isNotEmpty', {}],
    ]);
  });

  it('refuses a malformed code and an overlong name, and still returns a code it could read', async () => {
    expect(await errorsOf({ code: 'zz.101' })).toEqual([['code', '"zz.101" is not a course code (letters A-Z and digits, 2 to 20)']]);
    const long = await checkCatalogRow(row({ name_vi: 'x'.repeat(256), name_en: 'y'.repeat(256) }));
    expect(long.errors.map((e) => e.field)).toEqual(['name_vi', 'name_en']);
    expect([long.code, long.values]).toEqual(['ZZ101', null]);
  });
});

describe('review versions: the values from before the refactor, so a file previewed before a deploy still confirms after it', () => {
  const current = { nameVi: 'Học phần thử', nameEn: null, credits: 4, theoryPeriods: 30, labPeriods: 0, exercisePeriods: 0, projectPeriods: 0 };
  const proposed = { ...current, credits: 3, nameEn: 'Trial Course' };
  const affected = ['00000000-0000-4000-8000-0000000000c1', '00000000-0000-4000-8000-0000000000c2'].map((curriculumId) => ({ curriculumId, curriculumCode: 'ZZ', programCode: 'ZZ', cohortYear: 2024 }));
  const impact = 'oNYs1fxh3MFOA5MEaqw_XjoX9_ln7ZxZK0eYPmRRqE8';

  it('keeps the version of a shared-course change', () => {
    expect(impactVersion('ZZ101', current, proposed, affected)).toBe(impact);
  });

  it('keeps the version of a catalog courses file', () => {
    const rows = [
      { code: 'ZZ101', values: proposed, action: 'update' as const, impactVersion: impact },
      { code: 'ZZ102', values: current, action: 'insert' as const, impactVersion: null },
      { code: 'ZZ103', values: current, action: 'no_op' as const, impactVersion: null },
    ];
    expect(catalogReviewVersion('f12-structural-1', rows)).toBe('LmAxdUO13TXHORF1QD1qAEZm31HJPqySO_KDF55M7qY');
  });

  it('keeps the version of a group-links file', () => {
    const group = '00000000-0000-4000-8000-0000000000a1';
    const rows = [
      { groupName: 'Nhóm thử', groupId: group, code: 'ZZ101', action: 'insert' as const },
      { groupName: 'Nhóm thử', groupId: group, code: 'ZZ102', action: 'no_op' as const },
    ];
    expect(linksReviewVersion('f12-structural-1', '00000000-0000-4000-8000-0000000000p1', '00000000-0000-4000-8000-0000000000c1', rows)).toBe('Tsc6Rxo6GM2zCBpKywA9L3_1m84HNCgk4c1w730wGCQ');
  });
});

const CALLER = '00000000-0000-4000-8000-0000000000aa';
const PROGRAM = '00000000-0000-4000-8000-0000000000bb';
const COHORT = '00000000-0000-4000-8000-0000000000cc';
const GROUP = '00000000-0000-4000-8000-0000000000dd';
const COURSES_HEADER = CATALOG_COURSES_HEADER.join(',');
const LINKS_HEADER = 'requirement_group_name,course_code';
const SAVED = { code: 'ZZ102', nameVi: 'Học phần cũ', nameEn: null, credits: 3, theoryPeriods: 0, labPeriods: 0, exercisePeriods: 0, projectPeriods: 0 };

function importService(options: { saved?: object[]; affected?: object[]; groups?: object[]; links?: object[]; inCatalog?: boolean; cohortFound?: boolean } = {}) {
  const query = vi.fn(async (sql: string, [codes]: [string[]]) => {
    if (sql.includes('FROM "requirement_groups" WHERE')) return options.groups ?? [{ id: GROUP, name: 'Core' }];
    if (sql.includes('FROM "requirement_group_courses" l')) return options.links ?? [];
    if (sql.includes('FROM "courses"')) return options.inCatalog === false ? [] : codes.map((code) => ({ code }));
    return [];
  });
  const repo = {
    findBy: vi.fn(async () => options.saved ?? []),
    findOneBy: vi.fn(async () => (options.cohortFound === false ? null : { id: COHORT })),
  };
  const writes = fakeWrites({ query, getRepository: () => repo });
  const catalog = {
    insertCourse: vi.fn(async () => undefined),
    saveChange: vi.fn(async () => undefined),
    reviewChange: vi.fn(async () => ({ affected: options.affected ?? [], reviewVersion: 'impact-1' })),
  };
  const curricula = { insertLink: vi.fn(async () => undefined) };
  const service = new CsvImportService(writes.service, catalog as unknown as CatalogAdminService, curricula as unknown as CurriculumAdminService);
  return { service, catalog, curricula, writes, query };
}

const preview = (csv: string) => ({ csv }) as ImportPreviewRequestDto;
const confirm = (csv: string, reviewVersion: string) => ({ csv, reviewVersion }) as ImportConfirmRequestDto;
const NEW_AND_CHANGED = `${COURSES_HEADER}\nZZ101,Học phần mới,,4,,,,\nZZ102,Học phần đổi,,3,0,0,0,0\n`;

describe('CsvImportService catalog import', () => {
  it('previews a new course as an insert and a changed one as an update with its old values', async () => {
    const { service, writes } = importService({ saved: [SAVED] });
    const result = await service.previewCatalog(CALLER, preview(NEW_AND_CHANGED));
    expect(result.errors).toEqual([]);
    expect(result.summary).toEqual({ inserts: 1, updates: 1, noOps: 0 });
    expect(result.rows.map((row) => [row.record, row.action, row.code])).toEqual([[2, 'insert', 'ZZ101'], [3, 'update', 'ZZ102']]);
    expect(result.rows[1]).toMatchObject({ changedFields: ['nameVi'], current: expect.objectContaining({ nameVi: 'Học phần cũ' }) });
    expect(result.reviewVersion).toEqual(expect.any(String));
    expect(writes.read).toHaveBeenCalledWith(CALLER, { permission: 'catalog_maintainer' }, expect.any(Function));
    expect(writes.run).not.toHaveBeenCalled();
  });

  it('previews a row that equals the saved course as a no-op', async () => {
    const { service } = importService({ saved: [SAVED] });
    const result = await service.previewCatalog(CALLER, preview(`${COURSES_HEADER}\nZZ102,Học phần cũ,,3,0,0,0,0\n`));
    expect(result.rows[0]).toMatchObject({ action: 'no_op', changedFields: [], current: null });
    expect(result.summary).toEqual({ inserts: 0, updates: 0, noOps: 1 });
  });

  it('keeps a blank period cell as unknown (null), which differs from a saved 0', async () => {
    const { service } = importService({ saved: [SAVED] });
    const result = await service.previewCatalog(CALLER, preview(`${COURSES_HEADER}\nZZ102,Học phần cũ,,3,,,,\n`));
    expect(result.rows[0]).toMatchObject({ action: 'update', changedFields: ['theoryPeriods', 'labPeriods', 'exercisePeriods', 'projectPeriods'] });
  });

  it('lists the curricula an update reaches once, sorted by program and cohort', async () => {
    const reached = [
      { curriculumId: 'c2', curriculumCode: 'B2025', programCode: 'B', cohortYear: 2025 },
      { curriculumId: 'c1', curriculumCode: 'A2024', programCode: 'A', cohortYear: 2024 },
    ];
    const { service } = importService({ saved: [SAVED], affected: reached });
    const result = await service.previewCatalog(CALLER, preview(`${COURSES_HEADER}\nZZ102,Học phần đổi,,3,0,0,0,0\n`));
    expect(result.affectedCurricula.map((c) => c.curriculumId)).toEqual(['c1', 'c2']);
  });

  it('sorts the curricula an update reaches by program code, then cohort year, whatever their order and ids', async () => {
    const reached = [
      { curriculumId: 'c1', curriculumCode: 'B2024', programCode: 'B', cohortYear: 2024 },
      { curriculumId: 'c2', curriculumCode: 'A2025', programCode: 'A', cohortYear: 2025 },
      { curriculumId: 'c3', curriculumCode: 'A2024', programCode: 'A', cohortYear: 2024 },
    ];
    const { service } = importService({ saved: [SAVED], affected: reached });
    const result = await service.previewCatalog(CALLER, preview(`${COURSES_HEADER}\nZZ102,Học phần đổi,,3,0,0,0,0\n`));
    expect(result.affectedCurricula.map((c) => c.curriculumCode)).toEqual(['A2024', 'A2025', 'B2024']);
  });

  it('lists a row error with no review version, and names a course twice in a file as an error', async () => {
    const { service } = importService();
    const result = await service.previewCatalog(CALLER, preview(`${COURSES_HEADER}\nZZ101,Một,,4,,,,\nZZ101,Hai,,4,,,,\nBAD CODE,Ba,,x,,,,\n`));
    expect(result.reviewVersion).toBeNull();
    expect(result.errors.map((e) => [e.record, e.field])).toEqual(expect.arrayContaining([[3, 'code'], [4, 'code'], [4, 'credits']]));
    expect(result.errors.map((e) => e.record)).toEqual([...result.errors.map((e) => e.record)].sort((a, b) => a - b));
  });

  it('lists the errors of one record in the order of its columns, a repeated code before a bad credit count', async () => {
    const { service } = importService();
    const result = await service.previewCatalog(CALLER, preview(`${COURSES_HEADER}\nZZ101,Một,,4,,,,\nZZ101,Hai,,x,,,,\n`));
    expect(result.errors.map((e) => [e.record, e.field, e.rule])).toEqual([
      [3, 'code', 'duplicateCourse'],
      [3, 'credits', 'min'],
      [3, 'credits', 'isInt'],
    ]);
  });

  it('reports each unreadable code as its own error, not as one course named twice', async () => {
    const { service } = importService();
    const result = await service.previewCatalog(CALLER, preview(`${COURSES_HEADER}\nzz.101,Một,,4,,,,\nzz.102,Hai,,4,,,,\n`));
    expect(result.errors.map((e) => [e.record, e.field, e.rule])).toEqual([
      [2, 'code', 'isCourseCode'],
      [3, 'code', 'isCourseCode'],
    ]);
  });

  it('versions a review with revision f12-structural-1 of the checks, so a file previewed before a deploy still confirms after it', async () => {
    const { service } = importService();
    const { reviewVersion } = await service.previewCatalog(CALLER, preview(`${COURSES_HEADER}\nZZ101,Học phần mới,,4,,,,\n`));
    const values = { nameVi: 'Học phần mới', nameEn: null, credits: 4, theoryPeriods: null, labPeriods: null, exercisePeriods: null, projectPeriods: null };
    expect(reviewVersion).toBe(catalogReviewVersion('f12-structural-1', [{ code: 'ZZ101', values, action: 'insert', impactVersion: null }]));
  });

  it('refuses a file with another header', async () => {
    const { service } = importService();
    await expect(service.previewCatalog(CALLER, preview('wrong,header\nx,y\n'))).rejects.toMatchObject({ status: 400 });
  });

  it('confirms by saving every insert and update in one write, and returns the summary', async () => {
    const { service, catalog, writes } = importService({ saved: [SAVED] });
    const { reviewVersion } = await service.previewCatalog(CALLER, preview(NEW_AND_CHANGED));
    await expect(service.confirmCatalog(CALLER, confirm(NEW_AND_CHANGED, reviewVersion!))).resolves.toEqual({ fileType: 'catalog_courses', summary: { inserts: 1, updates: 1, noOps: 0 } });
    expect(catalog.insertCourse).toHaveBeenCalledWith(expect.anything(), 'ZZ101', expect.objectContaining({ nameVi: 'Học phần mới' }));
    expect(catalog.saveChange).toHaveBeenCalledWith(expect.anything(), 'ZZ102', expect.objectContaining({ changed: ['nameVi'] }));
    expect(writes.run).toHaveBeenCalledTimes(1);
  });

  it('saves nothing for a no-op row', async () => {
    const { service, catalog } = importService({ saved: [SAVED] });
    const csv = `${COURSES_HEADER}\nZZ102,Học phần cũ,,3,0,0,0,0\n`;
    const { reviewVersion } = await service.previewCatalog(CALLER, preview(csv));
    await service.confirmCatalog(CALLER, confirm(csv, reviewVersion!));
    expect(catalog.insertCourse).not.toHaveBeenCalled();
    expect(catalog.saveChange).not.toHaveBeenCalled();
  });

  it('refuses to confirm a stale review version with 409, saving nothing', async () => {
    const { service, catalog } = importService();
    await expect(service.confirmCatalog(CALLER, confirm(NEW_AND_CHANGED, 'stale'))).rejects.toMatchObject({ status: 409 });
    expect(catalog.insertCourse).not.toHaveBeenCalled();
  });

  it('refuses to confirm a file with errors with 400, saving nothing', async () => {
    const { service, catalog } = importService();
    await expect(service.confirmCatalog(CALLER, confirm(`${COURSES_HEADER}\nBAD CODE,x,,1,,,,\n`, 'any'))).rejects.toMatchObject({ status: 400 });
    expect(catalog.insertCourse).not.toHaveBeenCalled();
  });

  it('says why it refuses a confirmation: a file to correct, or a preview to repeat', async () => {
    const { service } = importService();
    await expect(service.confirmCatalog(CALLER, confirm(`${COURSES_HEADER}\nBAD CODE,x,,1,,,,\n`, 'any'))).rejects.toMatchObject({
      response: { message: 'The file has errors; correct it and preview it again' },
    });
    await expect(service.confirmCatalog(CALLER, confirm(NEW_AND_CHANGED, 'stale'))).rejects.toMatchObject({
      response: { message: 'The file, or the saved data it touches, changed since the preview; preview it again' },
    });
  });

  it('answers 500 without the cause when something unexpected fails, and logs only the kind', async () => {
    const { service, writes } = importService();
    const errorLog = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    writes.read.mockRejectedValueOnce(new Error('secret detail ZZSECRET'));
    await expect(service.previewCatalog(CALLER, preview(NEW_AND_CHANGED))).rejects.toMatchObject({ status: 500 });
    expect(errorLog.mock.calls.flat().join(' ')).not.toContain('ZZSECRET');
    errorLog.mockRestore();
  });
});

describe('CsvImportService group link import', () => {
  const links = (...rows: string[]) => `${LINKS_HEADER}\n${rows.join('\n')}\n`;

  it('previews a new link as an insert and an existing one as a no-op, with the group id', async () => {
    const { service, writes } = importService({ links: [{ requirement_group_id: GROUP, course_code: 'ZZ102' }] });
    const result = await service.previewLinks(CALLER, PROGRAM, COHORT, preview(links('Core,zz101', 'Core,ZZ102')));
    expect(result.errors).toEqual([]);
    expect(result.rows).toEqual([
      { record: 2, action: 'insert', requirementGroupName: 'Core', requirementGroupId: GROUP, courseCode: 'ZZ101' },
      { record: 3, action: 'no_op', requirementGroupName: 'Core', requirementGroupId: GROUP, courseCode: 'ZZ102' },
    ]);
    expect(result.summary).toEqual({ inserts: 1, updates: 0, noOps: 1 });
    expect(result).toMatchObject({ fileType: 'group_links', programId: PROGRAM, curriculumId: COHORT });
    expect(writes.read).toHaveBeenCalledWith(CALLER, { program: PROGRAM }, expect.any(Function));
  });

  it('answers 404 for a cohort that is not in the program', async () => {
    const { service } = importService({ cohortFound: false });
    await expect(service.previewLinks(CALLER, PROGRAM, COHORT, preview(links('Core,ZZ101')))).rejects.toMatchObject({ status: 404 });
  });

  it('lists an unknown group, a course not in the catalog and a blank or malformed cell as row errors', async () => {
    const { service } = importService({ inCatalog: false });
    const result = await service.previewLinks(CALLER, PROGRAM, COHORT, preview(links('Nope,ZZ101', 'Core,ZZ102', ',ZZ103', 'Core,bad code')));
    expect(result.reviewVersion).toBeNull();
    expect(result.errors.map((e) => [e.record, e.field])).toEqual([[2, 'requirement_group_name'], [2, 'course_code'], [3, 'course_code'], [4, 'requirement_group_name'], [5, 'course_code']]);
  });

  it('asks the catalog once, however many courses the file names', async () => {
    const { service, query } = importService({ inCatalog: false });
    const result = await service.previewLinks(CALLER, PROGRAM, COHORT, preview(links('Core,ZZ103', 'Core,ZZ101', 'Core,ZZ102')));
    expect(query.mock.calls.filter(([sql]) => sql.includes('FROM "courses"'))).toHaveLength(1);
    expect(result.errors.map((e) => [e.record, e.values])).toEqual([[2, { codes: ['ZZ103'] }], [3, { codes: ['ZZ101'] }], [4, { codes: ['ZZ102'] }]]);
  });

  it('names a link twice in a file as an error on the second record', async () => {
    const { service } = importService();
    const result = await service.previewLinks(CALLER, PROGRAM, COHORT, preview(links('Core,ZZ101', 'Core,zz101')));
    expect(result.errors).toEqual([{ record: 3, field: 'course_code', rule: 'duplicateLink', values: { codes: ['ZZ101'], record: 2 }, message: expect.stringContaining('record 2') }]);
  });

  it('confirms by inserting only the new links', async () => {
    const { service, curricula } = importService({ links: [{ requirement_group_id: GROUP, course_code: 'ZZ102' }] });
    const csv = links('Core,ZZ101', 'Core,ZZ102');
    const { reviewVersion } = await service.previewLinks(CALLER, PROGRAM, COHORT, preview(csv));
    await expect(service.confirmLinks(CALLER, PROGRAM, COHORT, confirm(csv, reviewVersion!))).resolves.toEqual({ fileType: 'group_links', summary: { inserts: 1, updates: 0, noOps: 1 } });
    expect(curricula.insertLink).toHaveBeenCalledTimes(1);
    expect(curricula.insertLink).toHaveBeenCalledWith(expect.anything(), GROUP, 'ZZ101');
  });

  it('refuses to confirm when the cohort changed since the preview, saving nothing', async () => {
    const { service, curricula } = importService();
    await expect(service.confirmLinks(CALLER, PROGRAM, COHORT, confirm(links('Core,ZZ101'), 'stale'))).rejects.toMatchObject({ status: 409 });
    expect(curricula.insertLink).not.toHaveBeenCalled();
  });

  it('refuses to confirm a file whose group is unknown with 409, because a file does not create groups and the reference may have changed', async () => {
    const { service, curricula } = importService();
    await expect(service.confirmLinks(CALLER, PROGRAM, COHORT, confirm(links('Nope,ZZ101'), 'any'))).rejects.toMatchObject({ status: 409 });
    expect(curricula.insertLink).not.toHaveBeenCalled();
  });
});
