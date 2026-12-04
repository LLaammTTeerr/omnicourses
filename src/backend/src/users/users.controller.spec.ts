import { describe, expect, it, vi } from 'vitest';
import { UpdateProfileDto } from './user.dto.js';
import { User } from './user.entity.js';
import { UsersController } from './users.controller.js';
import { UsersService } from './users.service.js';

const user = { id: '00000000-0000-4000-8000-0000000000aa', email: 'student@example.com', displayName: 'Synthetic Student' } as User;

describe('UsersController', () => {
  it('shows the signed-in user without calling the service', () => {
    const users = { updateProfile: vi.fn() };
    const me = new UsersController(users as unknown as UsersService).me(user);
    expect(me).toMatchObject({ id: user.id, email: user.email });
    expect(users.updateProfile).not.toHaveBeenCalled();
  });

  it('returns the account as the service saved it', async () => {
    const saved = { ...user, className: '24CTT1' } as User;
    const users = { updateProfile: vi.fn().mockResolvedValue(saved) };
    const dto = { className: '24CTT1' } as UpdateProfileDto;
    const me = await new UsersController(users as unknown as UsersService).updateMe(user, dto);
    expect(users.updateProfile).toHaveBeenCalledWith(user.id, dto);
    expect(me).toMatchObject({ id: user.id, className: '24CTT1' });
  });

  it('passes a failure from the service on to the caller', async () => {
    const users = { updateProfile: vi.fn().mockRejectedValue(new Error('gone')) };
    await expect(new UsersController(users as unknown as UsersService).updateMe(user, {} as UpdateProfileDto)).rejects.toThrow('gone');
  });
});
