import { createHash } from 'node:crypto';
import { HttpException, HttpStatus, UnauthorizedException } from '@nestjs/common';
import { hash } from '@node-rs/argon2';
import { FindOperator } from 'typeorm';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { Clock } from '../config/clock.js';
import { MINUTE_MS, SECOND_MS } from '../config/time.js';
import { User } from '../users/user.entity.js';
import { OnboardingService } from '../onboarding/onboarding.service.js';
import { UsersService } from '../users/users.service.js';
import { AccountLockout } from './account-lockout.js';
import type { EmailVerificationService } from './email-verification.service.js';
import { accountAttemptKey, ARGON2_OPTIONS, AuthService } from './auth.service.js';
import { ACCOUNT_LOCKOUT } from './rate-limits.js';

const PASSWORD = 'correct horse battery';
const WRONG = 'wrong password!';
const EMAIL = 'student@example.com';
const LOCKED_MESSAGE = 'Too many wrong passwords for this account; it is locked for up to 15 minutes';

type Row = { attemptKey: string; attemptedAt: Date };

function makeAttemptRepo() {
  const rows: Row[] = [];
  const locks = new Map<string, Promise<void>>();
  const queries: [string, unknown[]][] = [];
  const removeWhere = (matches: (row: Row) => boolean) => {
    for (let i = rows.length - 1; i >= 0; i--) if (matches(rows[i]!)) rows.splice(i, 1);
  };

  return {
    rows,
    queries,
    query: vi.fn(async (sql: string, params: unknown[]) => {
      queries.push([sql, params]);
      const [cutoff, limit] = params as [Date, number];
      let purged = 0;
      for (let i = rows.length - 1; i >= 0 && purged < limit; i--) {
        if (rows[i]!.attemptedAt.getTime() <= cutoff.getTime()) {
          rows.splice(i, 1);
          purged++;
        }
      }
      return [];
    }),
    delete: vi.fn(async ({ attemptKey }: { attemptKey: string }) => removeWhere((row) => row.attemptKey === attemptKey)),
    manager: {
      transaction: vi.fn(async <T>(work: (em: unknown) => Promise<T>): Promise<T> => {
        let release: (() => void) | null = null;
        const em = {
          query: vi.fn(async (sql: string, params: unknown[]) => {
            queries.push([sql, params]);
            const key = params[1] as string;
            const previous = locks.get(key) ?? Promise.resolve();
            const gate = new Promise<void>((resolve) => (release = resolve));
            locks.set(key, previous.then(() => gate));
            await previous;
            return [];
          }),
          delete: vi.fn(async (_entity: unknown, where: { attemptKey: string; attemptedAt: FindOperator<Date> }) =>
            removeWhere((row) => row.attemptKey === where.attemptKey && row.attemptedAt.getTime() <= where.attemptedAt.value.getTime()),
          ),
          find: vi.fn(async (_entity: unknown, options: { where: { attemptKey: string }; take: number }) =>
            rows
              .filter((row) => row.attemptKey === options.where.attemptKey)
              .sort((a, b) => b.attemptedAt.getTime() - a.attemptedAt.getTime())
              .slice(0, options.take)
              .map((row) => ({ ...row })),
          ),
          insert: vi.fn(async (_entity: unknown, row: Row) => rows.push({ attemptKey: row.attemptKey, attemptedAt: new Date(row.attemptedAt) })),
        };
        try {
          return await work(em);
        } finally {
          (release as (() => void) | null)?.();
        }
      }),
    },
  };
}

function makeUser(overrides: Partial<User> = {}): User {
  return {
    id: '00000000-0000-4000-8000-000000000001',
    email: EMAIL,
    passwordHash: null,
    displayName: 'Test Student',
    emailVerifiedAt: null,
    deletionRequestedAt: null,
    purgeAfter: null,
    createdAt: new Date(),
    ...overrides,
  } as User;
}

const statusOf = (outcome: PromiseSettledResult<unknown>): number =>
  outcome.status === 'rejected' && outcome.reason instanceof HttpException ? outcome.reason.getStatus() : HttpStatus.OK;

describe('AccountLockout', () => {
  let passwordHash: string;
  let attempts: ReturnType<typeof makeAttemptRepo>;
  let users: { findByEmailForAuth: ReturnType<typeof vi.fn>; cancelDeletion: ReturnType<typeof vi.fn> };
  let currentNow: Date;
  let service: AuthService;

  const newService = () => {
    const sessions = { create: vi.fn((fields: object) => fields), save: vi.fn(async (s: object) => s), delete: vi.fn(async () => ({ affected: 0 })) };
    const issuing = { query: vi.fn(async () => [{}]), getRepository: () => sessions };
    return new AuthService(
      { ...sessions, manager: { transaction: vi.fn(async (work: (tx: unknown) => unknown) => work(issuing)) } } as never,
      new AccountLockout(attempts as never),
      users as unknown as UsersService,
      { answersFor: vi.fn(async () => null) } as unknown as OnboardingService,
      { isOfferedTo: () => false } as unknown as EmailVerificationService,
      { now: () => new Date(currentNow) } satisfies Clock,
    );
  };
  const later = (ms: number) => void (currentNow = new Date(currentNow.getTime() + ms));
  const signIn = (password: string, email = EMAIL, on = service) => on.signIn({ email, password }, 'vitest');
  const failSignIns = async (count: number, spacingMs = 0) => {
    for (let i = 0; i < count; i++) {
      await expect(signIn(WRONG)).rejects.toBeInstanceOf(UnauthorizedException);
      later(spacingMs);
    }
  };

  beforeAll(async () => {
    passwordHash = await hash(PASSWORD, ARGON2_OPTIONS);
  });

  beforeEach(() => {
    currentNow = new Date('2026-12-06T08:00:00Z');
    attempts = makeAttemptRepo();
    users = {
      findByEmailForAuth: vi.fn(async () => makeUser({ passwordHash })),
      cancelDeletion: vi.fn(async () => true),
    };
    service = newService();
  });

  it('locks an account after 10 failed sign-ins and refuses even the right password without checking it', async () => {
    await failSignIns(ACCOUNT_LOCKOUT.failedAttempts);
    users.findByEmailForAuth.mockClear();

    const refused = await signIn(PASSWORD).catch((caught: unknown) => caught);

    expect(refused).toBeInstanceOf(HttpException);
    expect((refused as HttpException).getResponse()).toEqual({ statusCode: 429, code: 'too_many_sign_in_attempts', message: LOCKED_MESSAGE });
    expect(users.findByEmailForAuth).not.toHaveBeenCalled();
  });

  it('locks an unknown email exactly like a real account, so the lock reveals nothing about which accounts exist', async () => {
    const unknown = 'nobody@example.com';
    users.findByEmailForAuth.mockResolvedValue(null);
    const errorBody = (outcome: unknown) => (outcome as HttpException).getResponse();

    for (let i = 0; i < ACCOUNT_LOCKOUT.failedAttempts; i++) {
      expect(errorBody(await signIn(PASSWORD, unknown).catch((caught: unknown) => caught))).toEqual({
        statusCode: 401,
        code: 'invalid_credentials',
        message: 'Invalid email or password',
      });
    }

    expect(errorBody(await signIn(PASSWORD, unknown).catch((caught: unknown) => caught))).toEqual({
      statusCode: 429,
      code: 'too_many_sign_in_attempts',
      message: LOCKED_MESSAGE,
    });
  });

  it('keeps the account locked for 15 minutes after the 10th failure', async () => {
    await failSignIns(ACCOUNT_LOCKOUT.failedAttempts, MINUTE_MS);
    later(-MINUTE_MS);

    later(15 * MINUTE_MS - SECOND_MS);
    await expect(signIn(PASSWORD)).rejects.toMatchObject({ status: HttpStatus.TOO_MANY_REQUESTS });
    later(SECOND_MS);
    await expect(signIn(PASSWORD)).resolves.toMatchObject({ accountRestored: false });
  });

  it('does not lock when the 10 failures span 15 minutes or more', async () => {
    await failSignIns(ACCOUNT_LOCKOUT.failedAttempts - 1);
    later(15 * MINUTE_MS);
    await failSignIns(1);

    await expect(signIn(PASSWORD)).resolves.toMatchObject({ accountRestored: false });
  });

  it('starts the count again after a successful sign-in', async () => {
    await failSignIns(ACCOUNT_LOCKOUT.failedAttempts - 1);
    await expect(signIn(PASSWORD)).resolves.toMatchObject({ accountRestored: false });
    await failSignIns(ACCOUNT_LOCKOUT.failedAttempts - 1);

    await expect(signIn(PASSWORD)).resolves.toMatchObject({ accountRestored: false });
  });

  it('lets exactly 10 of 11 parallel wrong passwords through to the check', async () => {
    const outcomes = await Promise.allSettled(Array.from({ length: 11 }, () => signIn(WRONG)));

    const statuses = outcomes.map(statusOf);
    expect(statuses.filter((code) => code === HttpStatus.UNAUTHORIZED)).toHaveLength(10);
    expect(statuses.filter((code) => code === HttpStatus.TOO_MANY_REQUESTS)).toHaveLength(1);
  });

  it('counts failures across server instances and leaves other accounts open', async () => {
    const secondInstance = newService();
    await failSignIns(6);
    for (let i = 0; i < 4; i++) await expect(signIn(WRONG, EMAIL, secondInstance)).rejects.toBeInstanceOf(UnauthorizedException);

    await expect(signIn(PASSWORD, EMAIL, secondInstance)).rejects.toMatchObject({ status: HttpStatus.TOO_MANY_REQUESTS });
    users.findByEmailForAuth.mockResolvedValueOnce(makeUser({ email: 'other@example.com', passwordHash }));
    await expect(signIn(PASSWORD, 'other@example.com')).resolves.toMatchObject({ accountRestored: false });
  });

  it('locks no other account, however many accounts are locked', async () => {
    const lockedAccounts = 1_000;
    for (let n = 0; n < lockedAccounts; n++) {
      const attemptKey = accountAttemptKey(`guess-${n}@example.com`);
      for (let i = 0; i < ACCOUNT_LOCKOUT.failedAttempts; i++) attempts.rows.push({ attemptKey, attemptedAt: currentNow });
    }
    await expect(signIn(PASSWORD, 'guess-0@example.com')).rejects.toMatchObject({ status: HttpStatus.TOO_MANY_REQUESTS });

    await expect(signIn(PASSWORD)).resolves.toMatchObject({ accountRestored: false });
  });

  it('clears the count on a right password even when restoring the account then fails, since the password was not a guess', async () => {
    await failSignIns(ACCOUNT_LOCKOUT.failedAttempts - 1);
    users.findByEmailForAuth.mockResolvedValueOnce(makeUser({ passwordHash, deletionRequestedAt: currentNow, purgeAfter: new Date(currentNow.getTime() + MINUTE_MS) }));
    users.cancelDeletion.mockResolvedValueOnce(false);

    await expect(signIn(PASSWORD)).rejects.toBeInstanceOf(UnauthorizedException);

    expect(attempts.rows.filter((row) => row.attemptKey === accountAttemptKey(EMAIL))).toEqual([]);
  });

  it('counts wrong passwords given to confirm an account deletion against the same lock as sign-in', async () => {
    const user = makeUser({ passwordHash });
    for (let i = 0; i < ACCOUNT_LOCKOUT.failedAttempts; i++) await expect(service.verifyPassword(user, WRONG)).resolves.toBe(false);

    await expect(service.verifyPassword(user, PASSWORD)).rejects.toMatchObject({ status: HttpStatus.TOO_MANY_REQUESTS });
    await expect(signIn(PASSWORD)).rejects.toMatchObject({ status: HttpStatus.TOO_MANY_REQUESTS });
  });

  it('starts the count again after a right password confirms an account deletion', async () => {
    const user = makeUser({ passwordHash });
    await failSignIns(ACCOUNT_LOCKOUT.failedAttempts - 1);
    await expect(service.verifyPassword(user, PASSWORD)).resolves.toBe(true);
    await failSignIns(ACCOUNT_LOCKOUT.failedAttempts - 1);

    await expect(signIn(PASSWORD)).resolves.toMatchObject({ accountRestored: false });
  });

  it('keys attempts on the account alone, hashed, so the address and the case of the email do not matter', () => {
    expect(accountAttemptKey(' Student@Example.com ')).toBe(accountAttemptKey(EMAIL));
    expect(accountAttemptKey(EMAIL)).toHaveLength(64);
    expect(accountAttemptKey(EMAIL)).not.toContain('@');
  });

  describe('a key that a stolen backup cannot match to an email (#28, ADR 0002)', () => {
    afterEach(() => vi.unstubAllEnvs());
    const sha256 = (text: string) => createHash('sha256').update(text).digest('hex');

    it('is not the plain SHA-256 of the email, which anyone with a list of emails could compute', () => {
      vi.stubEnv('DATABASE_URL', 'postgres://zz_role:zz-database-password-a@127.0.0.1:5432/zz_db');
      expect(accountAttemptKey(EMAIL)).not.toBe(sha256(EMAIL));
    });

    it('depends on the database password, which pg_dump never writes, and on nothing else in the address', () => {
      vi.stubEnv('DATABASE_URL', 'postgres://zz_role:zz-database-password-a@127.0.0.1:5432/zz_db');
      const withA = accountAttemptKey(EMAIL);
      vi.stubEnv('DATABASE_URL', 'postgres://zz_other:zz-database-password-a@10.0.0.9:5433/zz_other');
      expect(accountAttemptKey(EMAIL)).toBe(withA);
      vi.stubEnv('DATABASE_URL', 'postgres://zz_role:zz-database-password-b@127.0.0.1:5432/zz_db');
      expect(accountAttemptKey(EMAIL)).not.toBe(withA);
    });

    it.each([
      ['no password', 'postgres://zz_role@127.0.0.1:5432/zz_db'],
      ['the password only in the query', 'postgres://zz_role@127.0.0.1:5432/zz_db?password=zz-database-password-a'],
      ['a socket address', 'socket://zz_role@/var/run/postgresql?db=zz_db'],
      ['an empty password', 'postgres://zz_role:@127.0.0.1:5432/zz_db'],
      ['an address that cannot be parsed', 'zz not an address'],
    ])('stops the boot in production when DATABASE_URL has %s, since the key would be public', (_, url) => {
      vi.stubEnv('NODE_ENV', 'production');
      vi.stubEnv('DATABASE_URL', url);
      expect(() => newService()).toThrow(/^DATABASE_URL must be a valid address with the password in it, in production/);
      expect(() => newService()).not.toThrow(url);
    });

    it.each(['postgres://zz_role@127.0.0.1:5432/zz_db', 'socket://zz_role@/var/run/postgresql?db=zz_db'])(
      'boots without a password outside production, where the data is synthetic (%s)',
      (url) => {
        vi.stubEnv('NODE_ENV', 'test');
        vi.stubEnv('DATABASE_URL', url);
        expect(() => newService()).not.toThrow();
      },
    );
  });

  it('keeps 30 minutes of attempts and purges older ones of other accounts in small SKIP LOCKED batches', async () => {
    const expired = new Date(currentNow.getTime() - 31 * MINUTE_MS);
    for (let i = 0; i < 150; i++) attempts.rows.push({ attemptKey: accountAttemptKey(`old-${i}@example.com`), attemptedAt: expired });

    await failSignIns(1);

    const purge = attempts.queries.find(([sql]) => sql.includes('SKIP LOCKED'));
    expect(purge?.[0]).toContain('LIMIT $2');
    expect(purge?.[1]).toEqual([new Date(currentNow.getTime() - 30 * MINUTE_MS), 100]);
    expect(attempts.rows.filter((row) => row.attemptedAt.getTime() === expired.getTime())).toHaveLength(50);
  });
});
