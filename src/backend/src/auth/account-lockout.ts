import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { LessThanOrEqual, Repository } from 'typeorm';
import { NAMESPACED_LOCKS } from '../common/advisory-locks.js';
import { tooManySignInAttempts } from './auth-errors.js';
import { ACCOUNT_LOCKOUT } from './rate-limits.js';
import { SignInAttempt } from './sign-in-attempt.entity.js';

const SIGN_IN_ATTEMPT_PURGE_BATCH = 100;
const ATTEMPT_RETENTION_MS = ACCOUNT_LOCKOUT.windowMs + ACCOUNT_LOCKOUT.lockMs;

function lockedUntil(newestFirst: readonly Date[]): Date | null {
  const newest = newestFirst[0];
  const oldestOfLimit = newestFirst[ACCOUNT_LOCKOUT.failedAttempts - 1];
  if (!newest || !oldestOfLimit) return null;
  if (newest.getTime() - oldestOfLimit.getTime() >= ACCOUNT_LOCKOUT.windowMs) return null;
  return new Date(newest.getTime() + ACCOUNT_LOCKOUT.lockMs);
}

@Injectable()
export class AccountLockout {
  constructor(@InjectRepository(SignInAttempt) private readonly attempts: Repository<SignInAttempt>) {}

  async reserve(attemptKey: string, now: Date): Promise<void> {
    const cutoff = new Date(now.getTime() - ATTEMPT_RETENTION_MS);
    await this.attempts.manager.transaction(async (manager) => {
      await manager.query('SELECT pg_advisory_xact_lock($1, hashtext($2))', [
        NAMESPACED_LOCKS.signInAttempt,
        attemptKey,
      ]);
      await manager.delete(SignInAttempt, { attemptKey, attemptedAt: LessThanOrEqual(cutoff) });
      const recent = await manager.find(SignInAttempt, {
        where: { attemptKey },
        order: { attemptedAt: 'DESC' },
        take: ACCOUNT_LOCKOUT.failedAttempts,
      });
      const until = lockedUntil(recent.map((attempt) => attempt.attemptedAt));
      if (until && now.getTime() < until.getTime()) throw tooManySignInAttempts();
      await manager.insert(SignInAttempt, { attemptKey, attemptedAt: now });
    });
    await this.purge(cutoff);
  }

  async clear(attemptKey: string): Promise<void> {
    await this.attempts.delete({ attemptKey });
  }

  async purge(cutoff: Date): Promise<void> {
    await this.attempts.query(
      `DELETE FROM "sign_in_attempts" WHERE "id" IN (
        SELECT "id" FROM "sign_in_attempts" WHERE "attempted_at" <= $1
        LIMIT $2 FOR UPDATE SKIP LOCKED
      )`,
      [cutoff, SIGN_IN_ATTEMPT_PURGE_BATCH],
    );
  }
}
