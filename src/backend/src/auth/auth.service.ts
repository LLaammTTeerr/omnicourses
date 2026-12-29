import { createHmac, hkdfSync } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Algorithm, hash, verify } from '@node-rs/argon2';
import { EntityManager, IsNull, LessThanOrEqual, MoreThan, Not, Repository } from 'typeorm';
import { isRefusal, SQLSTATE } from '../common/failure-kind.js';
import { composed } from '../common/field-validators.js';
import { Clock } from '../config/clock.js';
import { databasePassword, sessionTtlDays } from '../config/env.js';
import { DAY_MS, MINUTE_MS, SECOND_MS } from '../config/time.js';
import { OnboardingService } from '../onboarding/onboarding.service.js';
import { isWaitingForDeletion, lockAccountRow, ROW_LOCK } from '../users/account-state.js';
import { UserDto } from '../users/user.dto.js';
import { User } from '../users/user.entity.js';
import { UsersService } from '../users/users.service.js';
import { EmailVerificationService } from './email-verification.service.js';
import { emailTaken, invalidCredentials, sessionNotFound, signInRequired } from './auth-errors.js';
import { AuthResultDto, SessionDto, SignInDto, SignUpDto } from './auth.dto.js';
import { Session, USER_AGENT_MAX_LENGTH } from './session.entity.js';
import { AccountLockout } from './account-lockout.js';
import { hashToken, newToken } from './tokens.js';

const RECORD_SESSION_USE_EVERY_MS = 5 * MINUTE_MS;
const lastSessionUse = (session: Session) => session.lastUsedAt ?? session.rotatedAt ?? session.createdAt;
export const MAX_SESSION_LIFETIME_DAYS = 30;
export const REFRESH_GRACE_MS = 30 * SECOND_MS;

export const ARGON2_OPTIONS = {
  algorithm: Algorithm.Argon2id,
  memoryCost: 19456,
  timeCost: 2,
  parallelism: 1,
} as const;

const hashPassword = (password: string): Promise<string> => hash(composed(password), ARGON2_OPTIONS);

const matchesPassword = async (passwordHash: string, typed: string): Promise<boolean> =>
  (await verify(passwordHash, composed(typed))) || (typed !== composed(typed) && (await verify(passwordHash, typed)));

const ATTEMPT_KEY_LABEL = 'omnicourse sign-in attempt key v1';
const ATTEMPT_KEY_BYTES = 32;
const NO_SALT = '';
const attemptKeySecret = (): Buffer => Buffer.from(hkdfSync('sha256', databasePassword(), NO_SALT, ATTEMPT_KEY_LABEL, ATTEMPT_KEY_BYTES));

export const accountAttemptKey = (email: string, secret = attemptKeySecret()): string =>
  createHmac('sha256', secret).update(email.trim().toLowerCase()).digest('hex');

@Injectable()
export class AuthService {
  private readonly dummyHash = hashPassword('omnicourse-timing-equalizer');
  private readonly attemptSecret = attemptKeySecret();
  private readonly sessionLifetimeDays = Math.min(sessionTtlDays(), MAX_SESSION_LIFETIME_DAYS);

  constructor(
    @InjectRepository(Session) private readonly sessions: Repository<Session>,
    private readonly accountLockout: AccountLockout,
    private readonly users: UsersService,
    private readonly onboarding: OnboardingService,
    private readonly emailVerification: EmailVerificationService,
    private readonly clock: Clock,
  ) {}

  async signUp(dto: SignUpDto, userAgent?: string): Promise<AuthResultDto> {
    const passwordHash = await hashPassword(dto.password);
    if (await this.users.findByEmail(dto.email)) throw emailTaken();
    const now = this.clock.now();
    const user = await this.users
      .create({
        email: dto.email,
        passwordHash,
        displayName: dto.displayName,
        consentAt: now,
      })
      .catch((error: unknown) => {
        throw isEmailTaken(error) ? emailTaken() : error;
      });
    const session = await this.issue(user, userAgent, now);
    void this.emailVerification.sendAfterSignUp(user);
    return { ...session, accountRestored: false };
  }

  async signIn(dto: SignInDto, userAgent?: string): Promise<AuthResultDto> {
    const now = this.clock.now();
    const user = await this.userWithPassword(dto.email, dto.password, now);
    if (!user) throw invalidCredentials();
    const accountRestored = isWaitingForDeletion(user);
    if (accountRestored && !(await this.users.cancelDeletion(user.id, now))) {
      throw invalidCredentials();
    }
    return { ...(await this.issue(user, userAgent, now)), accountRestored };
  }

  async verifyPassword(user: User, password: string): Promise<boolean> {
    return (await this.userWithPassword(user.email, password, this.clock.now())) !== null;
  }

  private async userWithPassword(email: string, password: string, now: Date): Promise<User | null> {
    const attemptKey = accountAttemptKey(email, this.attemptSecret);
    await this.accountLockout.reserve(attemptKey, now);
    const user = await this.users.findByEmailForAuth(email);
    const matches = await matchesPassword(user?.passwordHash ?? (await this.dummyHash), password);
    if (!user?.passwordHash || !matches) return null;
    await this.accountLockout.clear(attemptKey);
    return user;
  }

  async revokeAllWithin(manager: EntityManager, userId: string): Promise<void> {
    await manager.update(Session, { userId, revokedAt: IsNull() }, { revokedAt: this.clock.now() });
  }

  async authenticate(token: string, acceptsPrevious = false): Promise<{ user: User; session: Session } | null> {
    const tokenHash = hashToken(token);
    const now = this.clock.now();
    const session =
      (await this.sessions.findOne({ where: { tokenHash }, relations: { user: true } })) ??
      (acceptsPrevious ? await this.findWithinRefreshGrace(tokenHash, now) : null);
    if (!session || session.revokedAt || cappedExpiry(session).getTime() <= now.getTime()) return null;
    if (isWaitingForDeletion(session.user)) return null;
    await this.recordSessionUse(session, now);
    return { user: session.user, session };
  }

  async authenticateHeader(authorization: string | string[] | undefined, acceptsPrevious = false): Promise<{ user: User; session: Session } | null> {
    const token = bearerToken(authorization);
    return token ? this.authenticate(token, acceptsPrevious) : null;
  }

  async refresh(session: Session, authorization: string | string[] | undefined): Promise<AuthResultDto> {
    const now = this.clock.now();
    const expiresAt = new Date(Math.min(sessionExpiry(now, this.sessionLifetimeDays).getTime(), lifetimeEndMs(session)));
    if (expiresAt.getTime() <= now.getTime()) throw signInRequired();
    const token = newToken();
    const presentedPrevious = session.previousTokenHash === hashToken(bearerToken(authorization) ?? '');
    const rotation = presentedPrevious ? {} : { previousTokenHash: session.tokenHash, rotatedAt: now };
    const unchangedSinceRead = { id: session.id, tokenHash: session.tokenHash, revokedAt: IsNull() };
    const onboarding = await this.onboarding.answersFor(session.user.id);
    const result = await this.sessions.update(unchangedSinceRead, { tokenHash: hashToken(token), expiresAt, ...rotation });
    if (!result.affected) throw signInRequired();
    return { token, expiresAt, user: UserDto.from(session.user), accountRestored: false, onboarding, emailVerificationOffered: this.emailVerification.isOfferedTo(session.user) };
  }

  async signOut(session: Session): Promise<void> {
    await this.sessions.update(session.id, { revokedAt: this.clock.now() });
  }

  async listSessions(userId: string, currentId: string): Promise<SessionDto[]> {
    const now = this.clock.now();
    const live = await this.sessions.find({
      where: { userId, revokedAt: IsNull(), expiresAt: MoreThan(now) },
      order: { createdAt: 'DESC' },
    });
    return live
      .filter((session) => lifetimeEndMs(session) > now.getTime())
      .map((session) => ({
        id: session.id,
        userAgent: session.userAgent,
        createdAt: session.createdAt,
        expiresAt: cappedExpiry(session),
        lastUsedAt: lastSessionUse(session),
        current: session.id === currentId,
      }));
  }

  async deleteDeadSessions(now = this.clock.now()): Promise<number> {
    const oldestLiveCreation = new Date(now.getTime() - maxSessionLifetimeMs());
    const result = await this.sessions.delete([
      { expiresAt: LessThanOrEqual(now) },
      { createdAt: LessThanOrEqual(oldestLiveCreation) },
      { revokedAt: Not(IsNull()) },
    ]);
    return result.affected ?? 0;
  }

  async revoke(userId: string, sessionId: string): Promise<void> {
    const result = await this.sessions.update({ id: sessionId, userId, revokedAt: IsNull() }, { revokedAt: this.clock.now() });
    if (!result.affected) throw sessionNotFound();
  }

  async revokeOtherSessions(userId: string, currentId: string): Promise<void> {
    const now = this.clock.now();
    await this.sessions.update({ userId, id: Not(currentId), revokedAt: IsNull(), expiresAt: MoreThan(now) }, { revokedAt: now });
  }

  private async recordSessionUse(session: Session, now: Date): Promise<void> {
    const cutoff = new Date(now.getTime() - RECORD_SESSION_USE_EVERY_MS);
    if (lastSessionUse(session) > cutoff) return;
    const lastUsedAt = session.lastUsedAt ? LessThanOrEqual(cutoff) : IsNull();
    await this.sessions.update({ id: session.id, revokedAt: IsNull(), lastUsedAt }, { lastUsedAt: now });
  }

  private findWithinRefreshGrace(previousTokenHash: string, now: Date): Promise<Session | null> {
    return this.sessions.findOne({
      where: { previousTokenHash, rotatedAt: MoreThan(new Date(now.getTime() - REFRESH_GRACE_MS)) },
      relations: { user: true },
    });
  }

  private async issue(user: User, userAgent?: string, now = this.clock.now()): Promise<Omit<AuthResultDto, 'accountRestored'>> {
    const token = newToken();
    const expiresAt = sessionExpiry(now, this.sessionLifetimeDays);
    const onboarding = await this.onboarding.answersFor(user.id);
    await this.sessions.manager.transaction(async (tx) => {
      if (!(await lockAccountRow(tx, user.id, ROW_LOCK.keyShare, { activeOnly: true }))) throw invalidCredentials();
      const sessions = tx.getRepository(Session);
      await sessions.delete({ userId: user.id, expiresAt: LessThanOrEqual(now) });
      await sessions.save(
        sessions.create({
          userId: user.id,
          tokenHash: hashToken(token),
          userAgent: userAgent?.slice(0, USER_AGENT_MAX_LENGTH) ?? null,
          createdAt: now,
          expiresAt,
        }),
      );
    });
    return { token, expiresAt, user: UserDto.from(user), onboarding, emailVerificationOffered: this.emailVerification.isOfferedTo(user) };
  }
}

const isEmailTaken = (error: unknown): boolean =>
  isRefusal(error, [SQLSTATE.uniqueViolation]);

function bearerToken(header: string | string[] | undefined): string | null {
  if (typeof header !== 'string') return null;
  const [scheme, token] = header.split(' ');
  return scheme?.toLowerCase() === 'bearer' && token ? token : null;
}

function maxSessionLifetimeMs(): number {
  return MAX_SESSION_LIFETIME_DAYS * DAY_MS;
}

function sessionExpiry(issuedAt: Date, lifetimeDays: number): Date {
  return new Date(issuedAt.getTime() + lifetimeDays * DAY_MS);
}

function lifetimeEndMs(session: Session): number {
  return session.createdAt.getTime() + maxSessionLifetimeMs();
}

function cappedExpiry(session: Session): Date {
  return new Date(Math.min(session.expiresAt.getTime(), lifetimeEndMs(session)));
}
