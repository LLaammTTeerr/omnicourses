import { ConflictException, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { Algorithm, hash, parseOptions, verify } from '@node-rs/argon2';
import { IsNull, LessThanOrEqual, MoreThan, Not, QueryFailedError } from 'typeorm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Clock } from '../config/clock.js';
import { DAY_MS } from '../config/time.js';
import { OnboardingDto } from '../onboarding/onboarding.dto.js';
import { OnboardingService } from '../onboarding/onboarding.service.js';
import { User } from '../users/user.entity.js';
import { UsersService } from '../users/users.service.js';
import { ARGON2_OPTIONS, AuthService, REFRESH_GRACE_MS } from './auth.service.js';
import type { EmailVerificationService } from './email-verification.service.js';
import { Session, USER_AGENT_MAX_LENGTH } from './session.entity.js';
import { hashToken } from './tokens.js';

vi.mock('@node-rs/argon2', { spy: true });

const THIRTY_DAYS_MS = 30 * DAY_MS;
const TODAY = new Date('2026-11-27T08:00:00Z');
const SAVED_ANSWERS: OnboardingDto = {
  program: 'APCS',
  cohort: 2024,
  targetGraduationTerm: null,
  creditsPerTerm: 18,
  internshipTerm: null,
  finished: true,
};

function makeUser(overrides: Partial<User> = {}): User {
  return {
    id: '00000000-0000-4000-8000-000000000001',
    email: 'student@example.com',
    passwordHash: null,
    displayName: 'Test Student',
    emailVerifiedAt: null,
    deletionRequestedAt: null,
    purgeAfter: null,
    createdAt: new Date(),
    ...overrides,
  } as User;
}

function makeSession(overrides: Partial<Session> = {}): Session {
  const user = makeUser();
  return {
    id: '00000000-0000-4000-8000-0000000000aa',
    userId: user.id,
    user,
    tokenHash: hashToken('token'),
    createdAt: new Date(TODAY.getTime() - DAY_MS),
    expiresAt: new Date(Date.now() + DAY_MS),
    revokedAt: null,
    ...overrides,
  } as Session;
}

describe('AuthService', () => {
  let sessions: {
    create: ReturnType<typeof vi.fn>;
    save: ReturnType<typeof vi.fn>;
    findOne: ReturnType<typeof vi.fn>;
    update: ReturnType<typeof vi.fn>;
    find: ReturnType<typeof vi.fn>;
    delete: ReturnType<typeof vi.fn>;
    manager: { transaction: ReturnType<typeof vi.fn> };
  };
  let lockedAccounts: ReturnType<typeof vi.fn>;
  let accountLockout: { reserve: ReturnType<typeof vi.fn>; clear: ReturnType<typeof vi.fn> };
  let users: {
    findByEmail: ReturnType<typeof vi.fn>;
    findByEmailForAuth: ReturnType<typeof vi.fn>;
    create: ReturnType<typeof vi.fn>;
    cancelDeletion: ReturnType<typeof vi.fn>;
  };
  let onboarding: { answersFor: ReturnType<typeof vi.fn> };
  let emailVerification: { isOfferedTo: ReturnType<typeof vi.fn>; sendAfterSignUp: ReturnType<typeof vi.fn> };
  let currentNow: Date;
  let clock: Clock;
  let service: AuthService;

  beforeEach(() => {
    currentNow = new Date(TODAY);
    clock = { now: () => new Date(currentNow) };
    lockedAccounts = vi.fn(async () => [{}]);
    sessions = {
      create: vi.fn((fields: Partial<Session>) => fields),
      save: vi.fn(async (s: Partial<Session>) => s),
      findOne: vi.fn(),
      update: vi.fn(async () => ({ affected: 1 })),
      find: vi.fn(async () => []),
      delete: vi.fn(async () => ({ affected: 0 })),
      manager: { transaction: vi.fn(async (work: (tx: unknown) => unknown) => work({ query: lockedAccounts, getRepository: () => sessions })) },
    };
    accountLockout = { reserve: vi.fn(async () => undefined), clear: vi.fn(async () => undefined) };
    users = {
      findByEmail: vi.fn(async () => null),
      findByEmailForAuth: vi.fn(async () => null),
      create: vi.fn(async (f: Partial<User>) => makeUser(f)),
      cancelDeletion: vi.fn(async () => true),
    };
    onboarding = { answersFor: vi.fn(async () => SAVED_ANSWERS) };
    emailVerification = { isOfferedTo: vi.fn(() => false), sendAfterSignUp: vi.fn(async () => undefined) };
    service = new AuthService(
      sessions as never,
      accountLockout as unknown as never,
      users as unknown as UsersService,
      onboarding as unknown as OnboardingService,
      emailVerification as unknown as EmailVerificationService,
      clock,
    );
  });

  describe('signUp', () => {
    it('stores an explicit argon2id hash (m=19456, t=2, p=1), never the password, and records consent', async () => {
      const result = await service.signUp(
        { email: 'student@example.com', password: 'correct horse battery', displayName: 'Test Student', acceptedTerms: true },
        'vitest',
      );
      const stored = users.create.mock.calls[0]![0] as User;
      expect(stored.passwordHash).toMatch(/^\$argon2id\$v=19\$m=19456,t=2,p=1\$/);
      expect(parseOptions(stored.passwordHash!)).toMatchObject({
        algorithm: Algorithm.Argon2id,
        memoryCost: ARGON2_OPTIONS.memoryCost,
        timeCost: ARGON2_OPTIONS.timeCost,
        parallelism: ARGON2_OPTIONS.parallelism,
      });
      expect(await verify(stored.passwordHash!, 'correct horse battery')).toBe(true);
      expect(stored.consentAt).toBeInstanceOf(Date);
      expect(result.user).not.toHaveProperty('passwordHash');
    });

    it('stores only the SHA-256 of the issued token, sets createdAt from Clock, and cleans up expired sessions', async () => {
      const result = await service.signUp(
        { email: 'student@example.com', password: 'correct horse battery', displayName: 'Test Student', acceptedTerms: true },
      );
      const saved = sessions.save.mock.calls[0]![0] as Session;
      expect(saved.tokenHash).toBe(hashToken(result.token));
      expect(saved.createdAt).toEqual(currentNow);
      expect(sessions.delete).toHaveBeenCalledExactlyOnceWith({ userId: result.user.id, expiresAt: LessThanOrEqual(currentNow) });
    });

    it('starts the verification email without waiting for it', async () => {
      emailVerification.isOfferedTo.mockReturnValue(true);
      emailVerification.sendAfterSignUp.mockReturnValue(new Promise(() => undefined));
      const result = await service.signUp({ email: 'student@example.com', password: 'correct horse battery', displayName: 'X', acceptedTerms: true });
      expect(result.emailVerificationOffered).toBe(true);
      expect(emailVerification.sendAfterSignUp).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ email: 'student@example.com' }));
    });

    it('rejects an email that is already registered', async () => {
      users.findByEmail.mockResolvedValue(makeUser());
      await expect(
        service.signUp({ email: 'student@example.com', password: 'correct horse battery', displayName: 'X', acceptedTerms: true }),
      ).rejects.toBeInstanceOf(ConflictException);
    });

    it('says email_taken', async () => {
      users.findByEmail.mockResolvedValue(makeUser());
      const refused = await service
        .signUp({ email: 'student@example.com', password: 'correct horse battery', displayName: 'X', acceptedTerms: true })
        .catch((error: ConflictException) => error.getResponse());
      expect(refused).toEqual({ statusCode: 409, code: 'email_taken', message: 'An account with this email already exists' });
    });

    it('answers 409, not 500, when a concurrent sign-up took the email first', async () => {
      const duplicate = Object.assign(new Error('duplicate key'), { code: '23505', constraint: 'uq_users_email' });
      users.create.mockRejectedValueOnce(new QueryFailedError('INSERT INTO "users"', [], duplicate));
      await expect(
        service.signUp({ email: 'student@example.com', password: 'correct horse battery', displayName: 'X', acceptedTerms: true }),
      ).rejects.toBeInstanceOf(ConflictException);
      expect(sessions.save).not.toHaveBeenCalled();
    });

    it('lets any other database error through', async () => {
      const failure = new QueryFailedError('INSERT INTO "users"', [], Object.assign(new Error('check'), { code: '23514' }));
      users.create.mockRejectedValueOnce(failure);
      await expect(
        service.signUp({ email: 'student@example.com', password: 'correct horse battery', displayName: 'X', acceptedTerms: true }),
      ).rejects.toBe(failure);
    });
  });

  describe('user agent', () => {
    it.each([
      ['cut to the column length', 'a'.repeat(USER_AGENT_MAX_LENGTH + 1), 'a'.repeat(USER_AGENT_MAX_LENGTH)],
      ['whole when it fits', 'Firefox', 'Firefox'],
      ['as null when the request sends none', undefined, null],
    ])('is stored %s', async (_, userAgent, stored) => {
      await service.signUp({ email: 'student@example.com', password: 'correct horse battery', displayName: 'Test Student', acceptedTerms: true }, userAgent);
      expect((sessions.save.mock.calls[0]![0] as Session).userAgent).toBe(stored);
    });
  });

  describe('session lifetime', () => {
    afterEach(() => vi.unstubAllEnvs());

    const issuedFor = async (ttlDays: string): Promise<number> => {
      vi.stubEnv('SESSION_TTL_DAYS', ttlDays);
      const issuedAt = new Date('2026-11-26T03:00:00Z');
      const { expiresAt } = await new AuthService(
        sessions as never,
        accountLockout as unknown as never,
        users as unknown as UsersService,
        onboarding as unknown as OnboardingService,
        emailVerification as unknown as EmailVerificationService,
        { now: () => new Date(issuedAt) } as Clock,
      ).signUp({
        email: 'student@example.com',
        password: 'correct horse battery',
        displayName: 'Test Student',
        acceptedTerms: true,
      });
      return expiresAt.getTime() - issuedAt.getTime();
    };

    it('lasts SESSION_TTL_DAYS days up to the 30-day maximum', async () => {
      expect(await issuedFor('3')).toBe(3 * DAY_MS);
      expect(await issuedFor('45')).toBe(THIRTY_DAYS_MS);
    });

    it('never lasts beyond 30 days, whatever SESSION_TTL_DAYS says', async () => {
      expect(await issuedFor('1000')).toBe(THIRTY_DAYS_MS);
    });

    it.each(['', ' '])('lasts 7 days when SESSION_TTL_DAYS is %j', async (value) => {
      expect(await issuedFor(value)).toBe(7 * DAY_MS);
    });

    it.each(['abc', '0'])('reads SESSION_TTL_DAYS when it is built, so %j stops the boot and never reaches a sign-in (#28 item 8)', (value) => {
      vi.stubEnv('SESSION_TTL_DAYS', value);
      expect(() => new AuthService(sessions as never, accountLockout as unknown as never, users as unknown as UsersService, onboarding as unknown as OnboardingService, emailVerification as unknown as EmailVerificationService, clock)).toThrow(/SESSION_TTL_DAYS/);
    });
  });

  describe('signIn', () => {
    it('rejects a wrong password and an unknown email with the same error', async () => {
      const passwordHash = (await service.signUp(
        { email: 'student@example.com', password: 'correct horse battery', displayName: 'X', acceptedTerms: true },
      ), (users.create.mock.calls[0]![0] as User).passwordHash);
      users.findByEmailForAuth.mockResolvedValueOnce(makeUser({ passwordHash }));
      const wrongPassword = service.signIn({ email: 'student@example.com', password: 'wrong password!' });
      await expect(wrongPassword).rejects.toThrow(new UnauthorizedException({ statusCode: 401, code: 'invalid_credentials', message: 'Invalid email or password' }));

      users.findByEmailForAuth.mockResolvedValueOnce(null);
      const unknownEmail = service.signIn({ email: 'nobody@example.com', password: 'whatever123' });
      await expect(unknownEmail).rejects.toThrow(new UnauthorizedException({ statusCode: 401, code: 'invalid_credentials', message: 'Invalid email or password' }));

      const bodies = await Promise.all([wrongPassword, unknownEmail].map((attempt) => attempt.catch((error: UnauthorizedException) => [error.getStatus(), error.getResponse()])));
      expect(bodies[0]).toEqual([401, { statusCode: 401, code: 'invalid_credentials', message: 'Invalid email or password' }]);
      expect(bodies[1]).toEqual(bodies[0]);
    });

    it('cancels a pending deletion and says so', async () => {
      const passwordHash = await hash('correct horse battery');
      users.findByEmailForAuth.mockResolvedValueOnce(makeUser({ passwordHash, deletionRequestedAt: new Date() }));
      const result = await service.signIn({ email: 'student@example.com', password: 'correct horse battery' });
      expect(result.accountRestored).toBe(true);
      expect(users.cancelDeletion).toHaveBeenCalledWith(makeUser().id, expect.any(Date));
    });

    it('refuses, without issuing a session, when the deletion can no longer be cancelled', async () => {
      const passwordHash = await hash('correct horse battery');
      users.findByEmailForAuth.mockResolvedValueOnce(
        makeUser({ passwordHash, deletionRequestedAt: new Date(currentNow.getTime() - 31 * DAY_MS), purgeAfter: new Date(currentNow.getTime() - DAY_MS) }),
      );
      users.cancelDeletion.mockResolvedValueOnce(false);
      await expect(service.signIn({ email: 'student@example.com', password: 'correct horse battery' })).rejects.toThrow(
        new UnauthorizedException({ statusCode: 401, code: 'invalid_credentials', message: 'Invalid email or password' }),
      );
      expect(sessions.save).not.toHaveBeenCalled();
    });

    it('refuses, without issuing a session, when a deletion request commits before the session is stored', async () => {
      users.findByEmailForAuth.mockResolvedValueOnce(makeUser({ passwordHash: await hash('correct horse battery') }));
      lockedAccounts.mockResolvedValueOnce([]);
      await expect(service.signIn({ email: 'student@example.com', password: 'correct horse battery' })).rejects.toThrow(
        new UnauthorizedException({ statusCode: 401, code: 'invalid_credentials', message: 'Invalid email or password' }),
      );
      expect(lockedAccounts).toHaveBeenCalledWith(expect.stringMatching(/"deletion_requested_at" IS NULL FOR KEY SHARE$/), [expect.any(String)]);
      expect(sessions.save).not.toHaveBeenCalled();
    });

    it('does not touch deletion state on a normal sign-in', async () => {
      users.findByEmailForAuth.mockResolvedValueOnce(makeUser({ passwordHash: await hash('correct horse battery') }));
      const result = await service.signIn({ email: 'student@example.com', password: 'correct horse battery' });
      expect(result.accountRestored).toBe(false);
      expect(users.cancelDeletion).not.toHaveBeenCalled();
    });

    it('refuses an account that signs in with Google, whatever password is given, and issues no session', async () => {
      users.findByEmailForAuth.mockResolvedValueOnce(makeUser({ passwordHash: null, googleSub: 'synthetic-google-subject' }));
      const refused = await service
        .signIn({ email: 'student@example.com', password: 'any password at all' })
        .catch((error: UnauthorizedException) => error.getResponse());
      expect(refused).toEqual({ statusCode: 401, code: 'invalid_credentials', message: 'Invalid email or password' });
      expect(sessions.save).not.toHaveBeenCalled();
    });
  });

  describe('onboarding answers in the result', () => {
    it('come with sign-up, sign-in and refresh, read for the user of the session', async () => {
      const signedUp = await service.signUp({ email: 'student@example.com', password: 'correct horse battery', displayName: 'X', acceptedTerms: true });
      expect(signedUp.onboarding).toEqual(SAVED_ANSWERS);

      const passwordHash = await hash('correct horse battery');
      users.findByEmailForAuth.mockResolvedValueOnce(makeUser({ passwordHash }));
      const signedIn = await service.signIn({ email: 'student@example.com', password: 'correct horse battery' });
      expect(signedIn.onboarding).toEqual(SAVED_ANSWERS);

      const session = makeSession();
      const refreshed = await service.refresh(session, 'Bearer token');
      expect(refreshed.onboarding).toEqual(SAVED_ANSWERS);
      expect(onboarding.answersFor.mock.calls).toEqual([[makeUser().id], [makeUser().id], [session.user.id]]);
    });

    it('are read before the token is rotated, so a read that fails leaves the session as it was', async () => {
      onboarding.answersFor.mockRejectedValueOnce(new Error('the database is away'));
      await expect(service.refresh(makeSession(), 'Bearer token')).rejects.toThrow('the database is away');
      expect(sessions.update).not.toHaveBeenCalled();
    });

    it('are read before a session is created at sign-in, so a read that fails creates none', async () => {
      users.findByEmailForAuth.mockResolvedValueOnce(makeUser({ passwordHash: await hash('correct horse battery') }));
      onboarding.answersFor.mockRejectedValueOnce(new Error('the database is away'));
      await expect(service.signIn({ email: 'student@example.com', password: 'correct horse battery' })).rejects.toThrow('the database is away');
      expect(sessions.save).not.toHaveBeenCalled();
    });
  });

  describe('verifyPassword', () => {
    it('accepts the right password and rejects a wrong one or a password-less account', async () => {
      const user = makeUser({ passwordHash: await hash('correct horse battery') });
      users.findByEmailForAuth.mockResolvedValue(user);
      await expect(service.verifyPassword(user, 'correct horse battery')).resolves.toBe(true);
      await expect(service.verifyPassword(user, 'wrong password!')).resolves.toBe(false);
      users.findByEmailForAuth.mockResolvedValue(makeUser({ passwordHash: null }));
      await expect(service.verifyPassword(makeUser({ passwordHash: null }), 'anything')).resolves.toBe(false);
    });

    describe('for a password with Vietnamese letters', () => {
      const composed = 'mật khẩu của tôi'.normalize('NFC');
      const decomposed = composed.normalize('NFD');

      it.each([
        ['decomposed letters after a sign-up with composed ones', composed, decomposed],
        ['composed letters after a sign-up with decomposed ones', decomposed, composed],
        ['decomposed letters both times', decomposed, decomposed],
      ])('accepts %s', async (_, signedUpWith, typed) => {
        await service.signUp({ email: 'student@example.com', password: signedUpWith, displayName: 'Synthetic Student', acceptedTerms: true });
        const { passwordHash } = users.create.mock.calls[0]![0] as User;
        const user = makeUser({ passwordHash });
        users.findByEmailForAuth.mockResolvedValue(user);
        await expect(service.verifyPassword(user, typed)).resolves.toBe(true);
      });

      it('still accepts what was typed at a sign-up from before passwords were composed', async () => {
        const user = makeUser({ passwordHash: await hash(decomposed, ARGON2_OPTIONS) });
        users.findByEmailForAuth.mockResolvedValue(user);
        await expect(service.verifyPassword(user, decomposed)).resolves.toBe(true);
      });

      it('checks an unknown email as often as a wrong password, so the time does not tell which emails have an account', async () => {
        const checksFor = async (user: User | null) => {
          users.findByEmailForAuth.mockResolvedValue(user);
          vi.mocked(verify).mockClear();
          await expect(service.signIn({ email: 'student@example.com', password: `không phải ${decomposed}` })).rejects.toBeInstanceOf(UnauthorizedException);
          return vi.mocked(verify).mock.calls.length;
        };
        const known = makeUser({ passwordHash: await hash(composed, ARGON2_OPTIONS) });
        expect(await checksFor(null)).toBe(await checksFor(known));
      });

      it('refuses the same letters without their marks', async () => {
        const user = makeUser({ passwordHash: await hash(composed, ARGON2_OPTIONS) });
        users.findByEmailForAuth.mockResolvedValue(user);
        await expect(service.verifyPassword(user, 'mat khau cua toi')).resolves.toBe(false);
      });
    });

    it('reads the stored hash, which the signed-in user of a request does not carry', async () => {
      const signedIn = makeUser({ passwordHash: undefined as unknown as null });
      users.findByEmailForAuth.mockResolvedValue(makeUser({ passwordHash: await hash('correct horse battery', ARGON2_OPTIONS) }));
      await expect(service.verifyPassword(signedIn, 'correct horse battery')).resolves.toBe(true);
      expect(users.findByEmailForAuth).toHaveBeenCalledWith(signedIn.email);
      await expect(service.verifyPassword(signedIn, 'wrong password!')).resolves.toBe(false);
    });
  });

  describe('authenticate', () => {
    it('returns the user for a live session', async () => {
      const session = makeSession({ createdAt: new Date(currentNow.getTime() - DAY_MS), expiresAt: new Date(currentNow.getTime() + DAY_MS) });
      sessions.findOne.mockResolvedValue(session);
      await expect(service.authenticate('token')).resolves.toEqual({ user: session.user, session });
    });

    it.each([
      ['unknown', () => null],
      ['expired', (now: Date) => makeSession({ expiresAt: new Date(now.getTime() - 1) })],
      ['revoked', (now: Date) => makeSession({ expiresAt: new Date(now.getTime() + DAY_MS), revokedAt: new Date(now) })],
      ['pending-deletion', (now: Date) => makeSession({ expiresAt: new Date(now.getTime() + DAY_MS), user: makeUser({ deletionRequestedAt: new Date(now) }) })],
      [
        'beyond 30-day max lifetime',
        (now: Date) =>
          makeSession({
            createdAt: new Date(now.getTime() - THIRTY_DAYS_MS),
            expiresAt: new Date(now.getTime() + DAY_MS),
          }),
      ],
    ])('returns null for an %s session', async (_, build) => {
      sessions.findOne.mockResolvedValue(build(currentNow));
      await expect(service.authenticate('token')).resolves.toBeNull();
    });
  });

  describe('with SESSION_TTL_DAYS above the 30-day maximum', () => {
    const OVER_CAP_DAYS = 31;

    beforeEach(() => {
      vi.stubEnv('SESSION_TTL_DAYS', '45');
      service = new AuthService(sessions as never, accountLockout as unknown as never, users as unknown as UsersService, onboarding as unknown as OnboardingService, emailVerification as unknown as EmailVerificationService, clock);
    });
    afterEach(() => vi.unstubAllEnvs());

    const pastCap = () => makeSession({ createdAt: new Date(currentNow.getTime() - OVER_CAP_DAYS * DAY_MS), expiresAt: new Date(currentNow.getTime() + DAY_MS) });

    it('refuses a session created 31 days ago', async () => {
      sessions.findOne.mockResolvedValue(pastCap());
      await expect(service.authenticate('token')).resolves.toBeNull();
    });

    it('refuses to refresh a session created 31 days ago as unauthorized', async () => {
      await expect(service.refresh(pastCap(), 'Bearer token')).rejects.toThrow(new UnauthorizedException({ statusCode: 401, code: 'unauthorized', message: 'Unauthorized' }));
      expect(sessions.update).not.toHaveBeenCalled();
      const refused = await service.refresh(pastCap(), 'Bearer token').catch((error: UnauthorizedException) => error.getResponse());
      expect(refused).toEqual({ statusCode: 401, code: 'unauthorized', message: 'Unauthorized' });
    });

    it('caps the listed expiry at creation plus 30 days', async () => {
      const createdAt = new Date(currentNow.getTime() - 10 * DAY_MS);
      sessions.find.mockResolvedValue([makeSession({ createdAt, expiresAt: new Date(createdAt.getTime() + 40 * DAY_MS) })]);
      const [listed] = await service.listSessions(makeUser().id, 'other');
      expect(listed?.expiresAt).toEqual(new Date(createdAt.getTime() + THIRTY_DAYS_MS));
    });

    it('does not list a session the moment it reaches the 30-day cap, when authenticate refuses it', async () => {
      const atCap = makeSession({ createdAt: new Date(currentNow.getTime() - THIRTY_DAYS_MS), expiresAt: new Date(currentNow.getTime() + DAY_MS) });
      sessions.findOne.mockResolvedValue(atCap);
      sessions.find.mockResolvedValue([atCap]);
      await expect(service.authenticate('token')).resolves.toBeNull();
      await expect(service.listSessions(makeUser().id, 'other')).resolves.toEqual([]);
    });

    it('does not list a session created 31 days ago', async () => {
      sessions.find.mockResolvedValue([pastCap()]);
      await expect(service.listSessions(makeUser().id, 'other')).resolves.toEqual([]);
    });
  });

  describe('refresh', () => {
    it('retires the old token at once and gives a new one a full lifetime', async () => {
      const session = makeSession({
        createdAt: new Date(currentNow.getTime() - DAY_MS),
        expiresAt: new Date(currentNow.getTime() + 1000),
      });
      sessions.findOne.mockImplementation(async ({ where }: { where: { tokenHash: string } }) => (where.tokenHash === session.tokenHash ? session : null));
      sessions.update.mockImplementation(async (_criteria: Partial<Session>, changes: Partial<Session>) => (Object.assign(session, changes), { affected: 1 }));

      const result = await service.refresh(session, 'Bearer token');
      await expect(service.authenticate('token')).resolves.toBeNull();
      await expect(service.authenticate(result.token)).resolves.toMatchObject({ session: { id: session.id } });
      expect(session.expiresAt.getTime()).toBeGreaterThan(currentNow.getTime() + 6 * DAY_MS);
    });

    it('caps refreshed expiry at 30 days from session.createdAt and rejects once 30 days have elapsed', async () => {
      const createdAt = new Date(currentNow.getTime() - 26 * DAY_MS);
      const session = makeSession({
        createdAt,
        expiresAt: new Date(currentNow.getTime() + DAY_MS),
      });

      const capped = await service.refresh(session, 'Bearer token');
      expect(capped.expiresAt.getTime()).toBe(createdAt.getTime() + THIRTY_DAYS_MS);
      expect(sessions.update).toHaveBeenCalledWith(
        expect.objectContaining({ id: session.id }),
        expect.objectContaining({ expiresAt: new Date(createdAt.getTime() + THIRTY_DAYS_MS) }),
      );

      sessions.update.mockClear();
      currentNow = new Date(createdAt.getTime() + THIRTY_DAYS_MS);
      await expect(service.refresh(session, 'Bearer token')).rejects.toThrow(new UnauthorizedException({ statusCode: 401, code: 'unauthorized', message: 'Unauthorized' }));
      expect(sessions.update).not.toHaveBeenCalled();
    });

    it('rotates the session only while it still holds the token hash it was read with and is not revoked', async () => {
      const session = makeSession({ createdAt: new Date(currentNow.getTime() - DAY_MS) });
      await service.refresh(session, 'Bearer token');
      expect(sessions.update).toHaveBeenCalledWith({ id: session.id, tokenHash: hashToken('token'), revokedAt: IsNull() }, expect.any(Object));
    });

    it('refuses as unauthorized when another refresh or a sign-out changed the session after it was read', async () => {
      const session = makeSession({ createdAt: new Date(currentNow.getTime() - DAY_MS) });
      sessions.update.mockResolvedValue({ affected: 0 });
      await expect(service.refresh(session, 'Bearer token')).rejects.toThrow(new UnauthorizedException({ statusCode: 401, code: 'unauthorized', message: 'Unauthorized' }));
    });
  });

  describe('refresh grace', () => {
    it('keeps the replaced token as the previous one and starts the grace at the rotation', async () => {
      const session = makeSession({ createdAt: new Date(currentNow.getTime() - DAY_MS) });
      await service.refresh(session, 'Bearer token');
      expect(sessions.update).toHaveBeenCalledWith(expect.objectContaining({ id: session.id }), expect.objectContaining({ previousTokenHash: hashToken('token'), rotatedAt: currentNow }));
    });

    it('replaces the lost successor without moving the previous token or the start of the grace', async () => {
      const rotatedAt = new Date(currentNow.getTime() - 1000);
      const session = makeSession({ createdAt: new Date(currentNow.getTime() - DAY_MS), tokenHash: hashToken('lost'), previousTokenHash: hashToken('token'), rotatedAt });
      const result = await service.refresh(session, 'Bearer token');
      const [criteria, changes] = sessions.update.mock.calls[0] as [Partial<Session>, Partial<Session>];
      expect(criteria.tokenHash).toBe(hashToken('lost'));
      expect(changes.tokenHash).toBe(hashToken(result.token));
      expect(changes).not.toHaveProperty('previousTokenHash');
      expect(changes).not.toHaveProperty('rotatedAt');
    });

    it('looks the previous token up only when the route accepts it, and only inside the grace', async () => {
      const session = makeSession({ createdAt: new Date(currentNow.getTime() - DAY_MS), expiresAt: new Date(currentNow.getTime() + DAY_MS) });
      sessions.findOne.mockImplementation(async ({ where }: { where: { previousTokenHash?: string } }) => (where.previousTokenHash ? session : null));

      await expect(service.authenticate('token')).resolves.toBeNull();
      await expect(service.authenticate('token', true)).resolves.toEqual({ user: session.user, session });
      expect(sessions.findOne).toHaveBeenLastCalledWith({
        where: { previousTokenHash: hashToken('token'), rotatedAt: MoreThan(new Date(currentNow.getTime() - REFRESH_GRACE_MS)) },
        relations: { user: true },
      });
    });

    it('takes a header\'s previous token only when the caller accepts it', async () => {
      const session = makeSession({ createdAt: new Date(currentNow.getTime() - DAY_MS), expiresAt: new Date(currentNow.getTime() + DAY_MS) });
      sessions.findOne.mockImplementation(async ({ where }: { where: { previousTokenHash?: string } }) => (where.previousTokenHash ? session : null));
      await expect(service.authenticateHeader('Bearer token')).resolves.toBeNull();
      await expect(service.authenticateHeader('Bearer token', true)).resolves.toEqual({ user: session.user, session });
    });

    it('refuses a revoked session found by its previous token', async () => {
      const session = makeSession({ createdAt: new Date(currentNow.getTime() - DAY_MS), revokedAt: new Date(currentNow) });
      sessions.findOne.mockImplementation(async ({ where }: { where: { previousTokenHash?: string } }) => (where.previousTokenHash ? session : null));
      await expect(service.authenticate('token', true)).resolves.toBeNull();
    });
  });

  describe('revoke', () => {
    it('only touches sessions owned by the caller', async () => {
      await service.revoke('user-1', 'session-1');
      expect(sessions.update).toHaveBeenCalledExactlyOnceWith({ id: 'session-1', userId: 'user-1', revokedAt: IsNull() }, { revokedAt: currentNow });
    });

    it('404s when nothing matched', async () => {
      sessions.update.mockResolvedValue({ affected: 0 });
      await expect(service.revoke('user-1', 'session-1')).rejects.toBeInstanceOf(NotFoundException);
      const refused = await service.revoke('user-1', 'session-1').catch((error: NotFoundException) => error.getResponse());
      expect(refused).toEqual({ statusCode: 404, code: 'not_found', message: 'Session not found' });
    });
  });

  describe('deleteDeadSessions', () => {
    it('deletes the rows that are expired, older than the 30-day cap, or revoked, and returns the count', async () => {
      sessions.delete.mockResolvedValue({ affected: 4 });
      await expect(service.deleteDeadSessions()).resolves.toBe(4);
      expect(sessions.delete).toHaveBeenCalledExactlyOnceWith([
        { expiresAt: LessThanOrEqual(currentNow) },
        { createdAt: LessThanOrEqual(new Date(currentNow.getTime() - THIRTY_DAYS_MS)) },
        { revokedAt: Not(IsNull()) },
      ]);
    });

    it('counts nothing when the database reports no count', async () => {
      sessions.delete.mockResolvedValue({ affected: undefined });
      await expect(service.deleteDeadSessions()).resolves.toBe(0);
    });
  });
});
