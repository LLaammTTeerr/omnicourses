import { describe, expect, it, vi } from 'vitest';
import { User } from '../users/user.entity.js';
import { ProgramAdminController } from './program-admin.controller.js';
import type { CreateCohortDto, CreateProgramDto, UpdateCohortDto, UpdateProgramDto } from './program-admin.dto.js';
import { ProgramAdminService } from './program-admin.service.js';

const user = { id: '00000000-0000-4000-8000-0000000000aa' } as User;
const PROGRAM_ID = '00000000-0000-4000-8000-0000000000bb';
const COHORT_ID = '00000000-0000-4000-8000-0000000000cc';
const details = { id: PROGRAM_ID };

function setup() {
  const programs = {
    createProgram: vi.fn().mockResolvedValue(details),
    updateProgram: vi.fn().mockResolvedValue(details),
    listCohorts: vi.fn().mockResolvedValue([{ id: COHORT_ID }]),
    createCohort: vi.fn().mockResolvedValue({ id: COHORT_ID }),
    getCohort: vi.fn().mockResolvedValue({ id: COHORT_ID }),
    updateCohort: vi.fn().mockResolvedValue({ id: COHORT_ID }),
  };
  return { programs, controller: new ProgramAdminController(programs as unknown as ProgramAdminService) };
}

describe('ProgramAdminController', () => {
  it('creates and updates a program as the signed-in user', async () => {
    const { programs, controller } = setup();
    const create = { code: 'ZZ' } as CreateProgramDto;
    const update = { nameVi: 'Mới' } as UpdateProgramDto;
    await expect(controller.createProgram(user, create)).resolves.toBe(details);
    await expect(controller.updateProgram(user, PROGRAM_ID, update)).resolves.toBe(details);
    expect(programs.createProgram).toHaveBeenCalledWith(user.id, create);
    expect(programs.updateProgram).toHaveBeenCalledWith(user.id, PROGRAM_ID, update);
  });

  it('lists the cohorts of a program, empty as an empty list', async () => {
    const { programs, controller } = setup();
    await expect(controller.listCohorts(user, PROGRAM_ID)).resolves.toEqual({ cohorts: [{ id: COHORT_ID }] });
    programs.listCohorts.mockResolvedValueOnce([]);
    await expect(controller.listCohorts(user, PROGRAM_ID)).resolves.toEqual({ cohorts: [] });
    expect(programs.listCohorts).toHaveBeenCalledWith(user.id, PROGRAM_ID);
  });

  it('creates, reads and updates a cohort of a program', async () => {
    const { programs, controller } = setup();
    const create = { cohortYear: 2030 } as CreateCohortDto;
    const update = { nameVi: 'Khóa' } as UpdateCohortDto;
    await controller.createCohort(user, PROGRAM_ID, create);
    await controller.getCohort(user, PROGRAM_ID, COHORT_ID);
    await controller.updateCohort(user, PROGRAM_ID, COHORT_ID, update);
    expect(programs.createCohort).toHaveBeenCalledWith(user.id, PROGRAM_ID, create);
    expect(programs.getCohort).toHaveBeenCalledWith(user.id, PROGRAM_ID, COHORT_ID);
    expect(programs.updateCohort).toHaveBeenCalledWith(user.id, PROGRAM_ID, COHORT_ID, update);
  });

  it('passes a not found failure on to the caller', async () => {
    const { programs, controller } = setup();
    programs.getCohort.mockRejectedValueOnce(new Error('not_found'));
    await expect(controller.getCohort(user, PROGRAM_ID, COHORT_ID)).rejects.toThrow('not_found');
  });
});
