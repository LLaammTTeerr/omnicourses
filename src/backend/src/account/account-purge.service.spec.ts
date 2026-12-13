import { Logger } from '@nestjs/common';
import { QueryFailedError, Repository } from 'typeorm';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Clock } from '../config/clock.js';
import { HOUR_MS } from '../config/time.js';
import { User } from '../users/user.entity.js';
import { UsersService } from '../users/users.service.js';
import { AuthService } from '../auth/auth.service.js';
import { AccountPurgeService } from './account-purge.service.js';

function refused(): QueryFailedError {
  const driverError = Object.assign(new Error('invalid input syntax for type uuid: "ZZSECRET"'), { code: '22P02' });
  return new QueryFailedError('DELETE FROM "users" WHERE "id" = $1 -- ZZSECRET', ['ZZSECRET'], driverError);
}

function linesOf(level: 'log' | 'error'): string[] {
  const lines: string[] = [];
  vi.spyOn(Logger.prototype, level).mockImplementation((...args: unknown[]) => void lines.push(args.map(String).join(' ')));
  return lines;
}

const errorLines = (): string[] => linesOf('error');
const infoLines = (): string[] => linesOf('log');

const noSessions = (): AuthService => ({ deleteDeadSessions: vi.fn().mockResolvedValue(0) }) as unknown as AuthService;

describe('AccountPurgeService', () => {
  afterEach(() => vi.restoreAllMocks());

  it('logs only the failure kind when it cannot find the accounts that are due', async () => {
    const lines = errorLines();
    const users = { find: vi.fn().mockRejectedValue(refused()) } as unknown as Repository<User>;
    await expect(new AccountPurgeService(new UsersService(users), noSessions(), new Clock()).purge()).resolves.toBe(0);
    expect(lines).toEqual(['Account purge failed: QueryFailedError, SQLSTATE 22P02']);
  });

  it('logs only the failure kind when it cannot delete an account, and goes on with the others', async () => {
    const lines = errorLines();
    const users = {
      find: vi.fn().mockResolvedValue([{ id: 'synthetic-1' }, { id: 'synthetic-2' }]),
      delete: vi.fn().mockRejectedValueOnce(refused()).mockResolvedValueOnce({ affected: 1 }),
    } as unknown as Repository<User>;
    vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    await expect(new AccountPurgeService(new UsersService(users), noSessions(), new Clock()).purge()).resolves.toBe(1);
    expect(lines[0]).toBe('Could not purge an account: QueryFailedError, SQLSTATE 22P02');
    expect(lines.join('\n')).not.toContain('ZZSECRET');
  });

  it('logs the frames, not the message, of a failure that is not a database error', async () => {
    const lines = errorLines();
    const users = { find: vi.fn().mockRejectedValue(new TypeError('Cannot read ZZSECRET')) } as unknown as Repository<User>;
    await new AccountPurgeService(new UsersService(users), noSessions(), new Clock()).purge();
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatch(/^Account purge failed: TypeError /);
    expect(lines[0]).toContain('account-purge.service.spec.ts');
    expect(lines[0]).not.toContain('ZZSECRET');
  });

  it('logs how many accounts it purged, and how many it could not as an error', async () => {
    const lines = errorLines();
    const infos = infoLines();
    const users = {
      find: vi.fn().mockResolvedValue([{ id: 'synthetic-1' }, { id: 'synthetic-2' }, { id: 'synthetic-3' }]),
      delete: vi.fn().mockRejectedValueOnce(refused()).mockResolvedValueOnce({ affected: 1 }).mockRejectedValueOnce(refused()),
    } as unknown as Repository<User>;
    await expect(new AccountPurgeService(new UsersService(users), noSessions(), new Clock()).purge()).resolves.toBe(1);
    expect(infos).toEqual(['Purged 1 account(s) after the deletion grace period']);
    expect(lines).toEqual([
      'Could not purge an account: QueryFailedError, SQLSTATE 22P02',
      'Could not purge an account: QueryFailedError, SQLSTATE 22P02',
      '2 account(s) are past their deletion deadline and could not be purged; retrying next hour',
    ]);
  });

  it('stays silent when no account is due', async () => {
    const lines = errorLines();
    const infos = infoLines();
    const users = { find: vi.fn().mockResolvedValue([]) } as unknown as Repository<User>;
    await expect(new AccountPurgeService(new UsersService(users), noSessions(), new Clock()).purge()).resolves.toBe(0);
    expect([...infos, ...lines]).toEqual([]);
  });

  it('logs only the count of removed sessions', async () => {
    const infos = infoLines();
    const auth = { deleteDeadSessions: vi.fn().mockResolvedValue(3) } as unknown as AuthService;
    const service = new AccountPurgeService({} as UsersService, auth, new Clock());
    await expect(service.removeDeadSessions()).resolves.toBe(3);
    expect(infos).toEqual(['Removed 3 session(s) that can no longer sign anyone in']);
  });

  it('stays silent when no session was removed', async () => {
    const infos = infoLines();
    const service = new AccountPurgeService({} as UsersService, noSessions(), new Clock());
    await expect(service.removeDeadSessions()).resolves.toBe(0);
    expect(infos).toEqual([]);
  });

  it('logs only the failure kind when it cannot remove sessions, and still purges accounts', async () => {
    const lines = errorLines();
    const auth = { deleteDeadSessions: vi.fn().mockRejectedValue(refused()) } as unknown as AuthService;
    const users = { find: vi.fn().mockResolvedValue([]) } as unknown as Repository<User>;
    await new AccountPurgeService(new UsersService(users), auth, new Clock()).runHourlyJobs();
    expect(lines).toEqual(['Dead session removal failed: QueryFailedError, SQLSTATE 22P02']);
    expect(users.find).toHaveBeenCalledOnce();
  });

  it('runs the jobs at start and then every hour, and stops when the module is destroyed', async () => {
    vi.useFakeTimers();
    try {
      const auth = { deleteDeadSessions: vi.fn().mockResolvedValue(0) } as unknown as AuthService;
      const users = { find: vi.fn().mockResolvedValue([]) } as unknown as Repository<User>;
      const service = new AccountPurgeService(new UsersService(users), auth, new Clock());
      service.onApplicationBootstrap();
      await vi.advanceTimersByTimeAsync(0);
      expect(auth.deleteDeadSessions).toHaveBeenCalledTimes(1);
      await vi.advanceTimersByTimeAsync(HOUR_MS);
      expect(auth.deleteDeadSessions).toHaveBeenCalledTimes(2);
      service.onModuleDestroy();
      await vi.advanceTimersByTimeAsync(HOUR_MS * 2);
      expect(auth.deleteDeadSessions).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });
});
