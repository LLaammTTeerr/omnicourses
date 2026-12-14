import { describe, expect, it, vi } from 'vitest';
import { COHORT_FIELDS, PROGRAM_FIELDS } from './program-admin.dto.js';
import type { CreateCohortDto, CreateProgramDto, UpdateCohortDto, UpdateProgramDto } from './program-admin.dto.js';
import { detailsPatch, ProgramAdminService } from './program-admin.service.js';
import { fakeWrites } from './testing/fake-admin-write.js';

const program = { code: 'ZZ-PROG', nameVi: 'Chương trình thử', nameEn: 'Trial Program' as string | null, faculty: null as string | null, trainingType: 'standard' as string | null };
const cohort = { programId: 'p', cohortYear: 2024, code: 'ZZ-PROG-2024', nameVi: 'Khóa thử', nameEn: null as string | null, language: 'en' as string | null, totalCreditsMin: 120 as number | null, offered: false };

describe('detailsPatch', () => {
  it('holds only the sent fields that differ from the stored row', () => {
    expect(detailsPatch(PROGRAM_FIELDS, program, {})).toEqual({});
    expect(detailsPatch(PROGRAM_FIELDS, program, { nameVi: 'Chương trình thử', nameEn: 'Trial Program', faculty: null })).toEqual({});
    expect(detailsPatch(PROGRAM_FIELDS, program, { nameVi: 'Tên mới', faculty: 'Khoa thử' })).toEqual({ nameVi: 'Tên mới', faculty: 'Khoa thử' });
  });

  it('stores a blank optional text as null', () => {
    expect(detailsPatch(PROGRAM_FIELDS, program, { nameEn: '  ' })).toEqual({ nameEn: null });
    expect(detailsPatch(PROGRAM_FIELDS, program, { nameEn: null })).toEqual({ nameEn: null });
    expect(detailsPatch(COHORT_FIELDS, cohort, { language: '' })).toEqual({ language: null });
    expect(detailsPatch(COHORT_FIELDS, cohort, { nameEn: '' })).toEqual({});
  });

  it('never carries an identifier or the training type, whatever the body object holds', () => {
    const body = { nameVi: 'Tên mới', code: 'ZZ-OTHER', trainingType: 'advanced', cohortYear: 2030, programId: 'q', totalCreditsMin: 1 };
    expect(detailsPatch(PROGRAM_FIELDS, program, body)).toEqual({ nameVi: 'Tên mới' });
    expect(detailsPatch(COHORT_FIELDS, cohort, body)).toEqual({ nameVi: 'Tên mới', totalCreditsMin: 1 });
  });

  it("carries a cohort's credit total only when it changes, null included", () => {
    expect(detailsPatch(COHORT_FIELDS, cohort, { totalCreditsMin: 120 })).toEqual({});
    expect(detailsPatch(COHORT_FIELDS, cohort, { totalCreditsMin: null })).toEqual({ totalCreditsMin: null });
    expect(detailsPatch(COHORT_FIELDS, cohort, { totalCreditsMin: 0 })).toEqual({ totalCreditsMin: 0 });
  });

  it('carries whether a cohort is offered only when it changes (#427)', () => {
    expect(detailsPatch(COHORT_FIELDS, cohort, { offered: false })).toEqual({});
    expect(detailsPatch(COHORT_FIELDS, cohort, { offered: true })).toEqual({ offered: true });
  });
});

const CALLER = '00000000-0000-4000-8000-0000000000aa';
const PROGRAM_ID = '00000000-0000-4000-8000-0000000000bb';
const COHORT_ID = '00000000-0000-4000-8000-0000000000cc';
const UPDATED_AT = new Date('2026-12-01T00:00:00Z');
const programRow = { id: PROGRAM_ID, code: 'ZZ', nameVi: 'Chương trình', nameEn: null, faculty: null, trainingType: 'standard', updatedAt: UPDATED_AT };
const cohortRow = { id: COHORT_ID, programId: PROGRAM_ID, cohortYear: 2030, code: 'ZZ2030', nameVi: 'Khóa 2030', nameEn: null, language: null, totalCreditsMin: 120, offered: false, updatedAt: UPDATED_AT };

function programService(options: { exists?: boolean[]; found?: unknown; rows?: unknown[] } = {}) {
  const exists = [...(options.exists ?? [])];
  const repo = {
    existsBy: vi.fn(async () => exists.shift() ?? false),
    insert: vi.fn(async () => ({ identifiers: [{ id: COHORT_ID }] })),
    update: vi.fn(async () => undefined),
    findOneBy: vi.fn(async () => (options.found === undefined ? programRow : options.found)),
    findOneByOrFail: vi.fn(async () => cohortRow),
    find: vi.fn(async () => options.rows ?? [cohortRow]),
  };
  const writes = fakeWrites({ getRepository: () => repo });
  return { service: new ProgramAdminService(writes.service), repo, writes };
}

describe('ProgramAdminService.createProgram', () => {
  const dto = { code: 'ZZ', nameVi: 'Chương trình', nameEn: ' ', faculty: '', trainingType: 'standard' } as CreateProgramDto;

  it('inserts a program as an access manager, blank optional texts as null', async () => {
    const { service, repo, writes } = programService();
    repo.findOneByOrFail.mockResolvedValueOnce(programRow as never);
    await expect(service.createProgram(CALLER, dto)).resolves.toEqual(programRow);
    expect(repo.insert).toHaveBeenCalledWith({ code: 'ZZ', nameVi: 'Chương trình', nameEn: null, faculty: null, trainingType: 'standard' });
    expect(writes.run).toHaveBeenCalledWith(CALLER, { permission: 'access_manager' }, expect.any(Function));
  });

  it('stores no training type when none is sent', async () => {
    const { service, repo } = programService();
    repo.findOneByOrFail.mockResolvedValueOnce(programRow as never);
    await service.createProgram(CALLER, { code: 'ZZ', nameVi: 'x' } as CreateProgramDto);
    expect(repo.insert).toHaveBeenCalledWith(expect.objectContaining({ trainingType: null }));
  });

  it('answers 409 for a code another program has, inserting nothing', async () => {
    const { service, repo } = programService({ exists: [true] });
    await expect(service.createProgram(CALLER, dto)).rejects.toMatchObject({ status: 409 });
    expect(repo.insert).not.toHaveBeenCalled();
  });
});

describe('ProgramAdminService.updateProgram', () => {
  it('updates only the fields that differ, as the program admin', async () => {
    const { service, repo, writes } = programService();
    repo.findOneByOrFail.mockResolvedValueOnce(programRow as never);
    await service.updateProgram(CALLER, PROGRAM_ID, { nameVi: 'Tên mới' } as UpdateProgramDto);
    expect(repo.update).toHaveBeenCalledWith({ id: PROGRAM_ID }, { nameVi: 'Tên mới' });
    expect(writes.run).toHaveBeenCalledWith(CALLER, { program: PROGRAM_ID }, expect.any(Function));
  });

  it('writes nothing when no field differs', async () => {
    const { service, repo } = programService();
    repo.findOneByOrFail.mockResolvedValueOnce(programRow as never);
    await service.updateProgram(CALLER, PROGRAM_ID, { nameVi: 'Chương trình' } as UpdateProgramDto);
    expect(repo.update).not.toHaveBeenCalled();
  });

  it('answers 404 for a program that does not exist', async () => {
    const { service } = programService({ found: null });
    await expect(service.updateProgram(CALLER, PROGRAM_ID, {} as UpdateProgramDto)).rejects.toMatchObject({ status: 404 });
  });
});

describe('ProgramAdminService cohorts', () => {
  it('lists the cohorts of a program, oldest first', async () => {
    const { service, repo } = programService();
    await expect(service.listCohorts(CALLER, PROGRAM_ID)).resolves.toEqual([cohortRow]);
    expect(repo.find).toHaveBeenCalledWith({ where: { programId: PROGRAM_ID }, order: { cohortYear: 'ASC' } });
  });

  it('lists no cohorts as an empty list', async () => {
    await expect(programService({ rows: [] }).service.listCohorts(CALLER, PROGRAM_ID)).resolves.toEqual([]);
  });

  it('reads one cohort of the program, and answers 404 for another program’s', async () => {
    await expect(programService({ found: cohortRow }).service.getCohort(CALLER, PROGRAM_ID, COHORT_ID)).resolves.toEqual(cohortRow);
    await expect(programService({ found: null }).service.getCohort(CALLER, PROGRAM_ID, COHORT_ID)).rejects.toMatchObject({ status: 404 });
  });

  const create = { cohortYear: 2030, code: 'ZZ2030', nameVi: 'Khóa 2030', nameEn: ' ', language: '', totalCreditsMin: 120 } as CreateCohortDto;

  it('creates a cohort with blank optional texts as null', async () => {
    const { service, repo } = programService();
    await expect(service.createCohort(CALLER, PROGRAM_ID, create)).resolves.toEqual(cohortRow);
    expect(repo.insert).toHaveBeenCalledWith({ programId: PROGRAM_ID, cohortYear: 2030, code: 'ZZ2030', nameVi: 'Khóa 2030', nameEn: null, language: null, totalCreditsMin: 120, offered: false });
  });

  it('creates a cohort offered to students only when asked to (#427)', async () => {
    const { service, repo } = programService();
    await service.createCohort(CALLER, PROGRAM_ID, { ...create, offered: true });
    expect(repo.insert).toHaveBeenCalledWith(expect.objectContaining({ offered: true }));
  });

  it('stores no minimum when none is sent', async () => {
    const { service, repo } = programService();
    const { totalCreditsMin: _sent, ...withoutMinimum } = create;
    await service.createCohort(CALLER, PROGRAM_ID, withoutMinimum);
    expect(repo.insert).toHaveBeenCalledWith(expect.objectContaining({ totalCreditsMin: null }));
  });

  it('answers 409 for a cohort year the program already has, and for a code another curriculum has', async () => {
    const sameYear = programService({ exists: [true] });
    await expect(sameYear.service.createCohort(CALLER, PROGRAM_ID, create)).rejects.toMatchObject({ status: 409 });
    const sameCode = programService({ exists: [false, true] });
    await expect(sameCode.service.createCohort(CALLER, PROGRAM_ID, create)).rejects.toMatchObject({ status: 409 });
    expect(sameYear.repo.insert).not.toHaveBeenCalled();
    expect(sameCode.repo.insert).not.toHaveBeenCalled();
  });

  it('answers 404 when creating a cohort in a program that does not exist', async () => {
    const { service, repo } = programService({ found: null });
    await expect(service.createCohort(CALLER, PROGRAM_ID, create)).rejects.toMatchObject({ status: 404 });
    expect(repo.insert).not.toHaveBeenCalled();
  });

  it('updates only the cohort fields that differ, and writes nothing when none does', async () => {
    const changed = programService({ found: cohortRow });
    await changed.service.updateCohort(CALLER, PROGRAM_ID, COHORT_ID, { nameVi: 'Tên mới' } as UpdateCohortDto);
    expect(changed.repo.update).toHaveBeenCalledWith({ id: COHORT_ID }, { nameVi: 'Tên mới' });
    const same = programService({ found: cohortRow });
    await same.service.updateCohort(CALLER, PROGRAM_ID, COHORT_ID, { nameVi: 'Khóa 2030' } as UpdateCohortDto);
    expect(same.repo.update).not.toHaveBeenCalled();
  });
});
