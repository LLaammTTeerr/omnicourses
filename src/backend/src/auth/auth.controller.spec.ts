import type { Request } from 'express';
import { describe, expect, it, vi } from 'vitest';
import { User } from '../users/user.entity.js';
import { AuthController } from './auth.controller.js';
import type { AuthResultDto, SignInDto, SignUpDto } from './auth.dto.js';
import { AuthService } from './auth.service.js';
import { Session } from './session.entity.js';

const USER_AGENT = 'synthetic-agent/1.0';
const SESSION_ID = '00000000-0000-4000-8000-000000000001';
const user = { id: '00000000-0000-4000-8000-0000000000aa' } as User;
const session = { id: SESSION_ID } as Session;
const result = { token: 'synthetic-token' } as AuthResultDto;

function setup() {
  const auth = {
    signUp: vi.fn().mockResolvedValue(result),
    signIn: vi.fn().mockResolvedValue(result),
    refresh: vi.fn().mockResolvedValue(result),
    signOut: vi.fn().mockResolvedValue(undefined),
    listSessions: vi.fn().mockResolvedValue([]),
    revoke: vi.fn().mockResolvedValue(undefined),
  };
  return { auth, controller: new AuthController(auth as unknown as AuthService) };
}

describe('AuthController', () => {
  it('signs up with the body and the user agent', async () => {
    const { auth, controller } = setup();
    const dto = { email: 'a@example.com' } as SignUpDto;
    await expect(controller.signUp(dto, USER_AGENT)).resolves.toBe(result);
    expect(auth.signUp).toHaveBeenCalledWith(dto, USER_AGENT);
  });

  it('signs up with no user agent header', async () => {
    const { auth, controller } = setup();
    const dto = {} as SignUpDto;
    await controller.signUp(dto);
    expect(auth.signUp).toHaveBeenCalledWith(dto, undefined);
  });

  it('signs in with the body, the user agent and the client address', async () => {
    const { auth, controller } = setup();
    const dto = { email: 'a@example.com' } as SignInDto;
    await expect(controller.signIn({ ip: '203.0.113.7' } as Request, dto, USER_AGENT)).resolves.toBe(result);
    expect(auth.signIn).toHaveBeenCalledWith(dto, USER_AGENT, '203.0.113.7');
  });

  it('signs in when the request carries no address', async () => {
    const { auth, controller } = setup();
    const dto = {} as SignInDto;
    await controller.signIn({} as Request, dto);
    expect(auth.signIn).toHaveBeenCalledWith(dto, undefined, undefined);
  });

  it('refreshes with the session and the bearer header it came with', async () => {
    const { auth, controller } = setup();
    await expect(controller.refresh({ headers: { authorization: 'Bearer old' } } as Request, session)).resolves.toBe(result);
    expect(auth.refresh).toHaveBeenCalledWith(session, 'Bearer old');
  });

  it('signs out the current session', async () => {
    const { auth, controller } = setup();
    await controller.signOut(session);
    expect(auth.signOut).toHaveBeenCalledWith(session);
  });

  it('lists the sessions of the signed-in user and marks the current one', async () => {
    const { auth, controller } = setup();
    await controller.sessions(user, session);
    expect(auth.listSessions).toHaveBeenCalledWith(user.id, SESSION_ID);
  });

  it('revokes one session of the signed-in user', async () => {
    const { auth, controller } = setup();
    await controller.revoke(user, SESSION_ID);
    expect(auth.revoke).toHaveBeenCalledWith(user.id, SESSION_ID);
  });

  it('passes a service failure on to the caller', async () => {
    const { auth, controller } = setup();
    auth.revoke.mockRejectedValueOnce(new Error('not_found'));
    await expect(controller.revoke(user, SESSION_ID)).rejects.toThrow('not_found');
  });
});
