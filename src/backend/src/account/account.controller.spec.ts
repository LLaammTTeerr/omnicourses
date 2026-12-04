import { describe, expect, it, vi } from 'vitest';
import { User } from '../users/user.entity.js';
import { AccountController } from './account.controller.js';
import type { AccountExportDto, DeleteAccountDto, DeletionScheduledDto } from './account.dto.js';
import { AccountService } from './account.service.js';

const user = { id: '00000000-0000-4000-8000-0000000000aa' } as User;

function setup() {
  const account = {
    export: vi.fn().mockResolvedValue({ user: {} } as AccountExportDto),
    requestDeletion: vi.fn().mockResolvedValue({ purgeAfter: new Date(0) } as DeletionScheduledDto),
  };
  return { account, controller: new AccountController(account as unknown as AccountService) };
}

describe('AccountController', () => {
  it('exports the data of the signed-in user', async () => {
    const { account, controller } = setup();
    await expect(controller.export(user)).resolves.toEqual({ user: {} });
    expect(account.export).toHaveBeenCalledWith(user.id);
  });

  it('asks for deletion with the user and the password they typed', async () => {
    const { account, controller } = setup();
    await controller.delete(user, { password: 'synthetic password' } as DeleteAccountDto);
    expect(account.requestDeletion).toHaveBeenCalledWith(user, 'synthetic password');
  });

  it('passes a wrong password failure on to the caller', async () => {
    const { account, controller } = setup();
    account.requestDeletion.mockRejectedValueOnce(new Error('wrong_password'));
    await expect(controller.delete(user, { password: 'x' } as DeleteAccountDto)).rejects.toThrow('wrong_password');
  });
});
