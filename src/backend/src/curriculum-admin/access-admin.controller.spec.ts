import { ROUTE_ARGS_METADATA } from '@nestjs/common/constants.js';
import { describe, expect, it, vi } from 'vitest';
import { User } from '../users/user.entity.js';
import { AccessAdminController } from './access-admin.controller.js';
import { AccessAdminService } from './access-admin.service.js';

const user = { id: '00000000-0000-4000-8000-0000000000aa' } as User;
const USER_ID = '00000000-0000-4000-8000-0000000000bb';
const PROGRAM_ID = '00000000-0000-4000-8000-0000000000cc';
const grants = { userId: USER_ID, programs: [], permissions: [] };

function setup() {
  const access = {
    programs: vi.fn().mockResolvedValue([{ id: PROGRAM_ID, code: 'ZZ', nameVi: 'ZZ' }]),
    grantsOf: vi.fn().mockResolvedValue(grants),
    grantProgram: vi.fn().mockResolvedValue(grants),
    revokeProgram: vi.fn().mockResolvedValue(grants),
    grantGlobal: vi.fn().mockResolvedValue(grants),
    revokeGlobal: vi.fn().mockResolvedValue(grants),
  };
  return { access, controller: new AccessAdminController(access as unknown as AccessAdminService) };
}

function permissionPipe() {
  const args = Reflect.getMetadata(ROUTE_ARGS_METADATA, AccessAdminController, 'grantGlobal') as Record<string, { data?: string; pipes: { transform(value: string): string }[] }>;
  const entry = Object.values(args).find((arg) => arg.data === 'permission')!;
  return entry.pipes[0]!;
}

describe('AccessAdminController', () => {
  it('lists the programs a manager may grant on', async () => {
    const { access, controller } = setup();
    await expect(controller.programs(user)).resolves.toEqual({ programs: [{ id: PROGRAM_ID, code: 'ZZ', nameVi: 'ZZ' }] });
    expect(access.programs).toHaveBeenCalledWith(user.id);
  });

  it('shows the grants of a user', async () => {
    const { access, controller } = setup();
    await expect(controller.grants(user, USER_ID)).resolves.toBe(grants);
    expect(access.grantsOf).toHaveBeenCalledWith(user.id, USER_ID);
  });

  it('grants and revokes a program for a user', async () => {
    const { access, controller } = setup();
    await controller.grantProgram(user, USER_ID, PROGRAM_ID);
    await controller.revokeProgram(user, USER_ID, PROGRAM_ID);
    expect(access.grantProgram).toHaveBeenCalledWith(user.id, USER_ID, PROGRAM_ID);
    expect(access.revokeProgram).toHaveBeenCalledWith(user.id, USER_ID, PROGRAM_ID);
  });

  it('grants and revokes a global permission for a user', async () => {
    const { access, controller } = setup();
    await controller.grantGlobal(user, USER_ID, 'catalog_maintainer');
    await controller.revokeGlobal(user, USER_ID, 'access_manager');
    expect(access.grantGlobal).toHaveBeenCalledWith(user.id, USER_ID, 'catalog_maintainer');
    expect(access.revokeGlobal).toHaveBeenCalledWith(user.id, USER_ID, 'access_manager');
  });

  it('passes a refusal on to the caller', async () => {
    const { access, controller } = setup();
    access.revokeGlobal.mockRejectedValueOnce(new Error('last_access_manager'));
    await expect(controller.revokeGlobal(user, USER_ID, 'access_manager')).rejects.toThrow('last_access_manager');
  });
});

describe('the permission path parameter', () => {
  it.each(['access_manager', 'catalog_maintainer'])('accepts %s', (permission) => {
    expect(permissionPipe().transform(permission)).toBe(permission);
  });

  it.each(['', 'Access_Manager', 'admin', 'constructor'])('refuses %j with a 400', (permission) => {
    expect(() => permissionPipe().transform(permission)).toThrow(expect.objectContaining({ status: 400 }));
  });
});
