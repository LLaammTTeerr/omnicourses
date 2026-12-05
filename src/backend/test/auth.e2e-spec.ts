import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { AccountPurgeService } from '../src/account/account-purge.service.js';
import { hashToken, REFRESH_GRACE_MS } from '../src/auth/auth.service.js';
import { Clock } from '../src/config/clock.js';
import { bootApp } from './support/app.js';
import { backendPid, waitUntilConnectionsQueuedBehind } from './support/locks.js';
import { PASSWORD as password } from './support/users.js';

const email = `student-${randomUUID()}@example.com`;

describe('Auth against PostgreSQL (e2e)', () => {
  let app: INestApplication;
  const http = () => request(app.getHttpServer());

  beforeAll(async () => {
    app = await bootApp();
  });

  afterAll(async () => {
    await app?.close();
  });

  afterEach(() => vi.unstubAllEnvs());

  it('requires consent and a 10+ character password at sign-up', async () => {
    await http().post('/api/auth/sign-up').send({ email, password, displayName: 'Test Student', acceptedTerms: false }).expect(400);
    await http().post('/api/auth/sign-up').send({ email, password: 'short', displayName: 'Test Student', acceptedTerms: true }).expect(400);
  });

  it('signs up, signs in, rotates, lists, revokes and signs out', async () => {
    const signUp = await http()
      .post('/api/auth/sign-up')
      .send({ email: email.toUpperCase(), password, displayName: 'Test Student', acceptedTerms: true })
      .expect(201);
    expect(signUp.body).toMatchObject({ user: { email, displayName: 'Test Student' }, accountRestored: false });
    expect(signUp.body.user).not.toHaveProperty('passwordHash');

    await http().post('/api/auth/sign-up').send({ email, password, displayName: 'Again', acceptedTerms: true }).expect(409);
    const wrongPassword = await http().post('/api/auth/sign-in').send({ email, password: 'wrong password!' }).expect(401);
    const unknownEmail = await http().post('/api/auth/sign-in').send({ email: `unknown-${email}`, password: 'wrong password!' }).expect(401);
    expect(wrongPassword.body).toEqual({ statusCode: 401, code: 'invalid_credentials', message: 'Invalid email or password' });
    expect(unknownEmail.body).toEqual(wrongPassword.body);

    const signIn = await http().post('/api/auth/sign-in').send({ email, password }).expect(200);
    const first = signIn.body.token as string;
    const me = await http().get('/api/users/me').set('Authorization', `Bearer ${first}`).expect(200);
    expect(me.body.email).toBe(email);

    const refreshed = await http().post('/api/auth/refresh').set('Authorization', `Bearer ${first}`).expect(200);
    expect(refreshed.body.accountRestored).toBe(false);
    const second = refreshed.body.token as string;
    await http().get('/api/users/me').set('Authorization', `Bearer ${first}`).expect(401);
    await http().get('/api/users/me').set('Authorization', `Bearer ${second}`).expect(200);

    const list = await http().get('/api/auth/sessions').set('Authorization', `Bearer ${second}`).expect(200);
    expect(list.body).toHaveLength(2);
    const other = list.body.find((s: { current: boolean }) => !s.current);
    await http().delete(`/api/auth/sessions/${other.id}`).set('Authorization', `Bearer ${second}`).expect(204);
    await http().get('/api/users/me').set('Authorization', `Bearer ${signUp.body.token}`).expect(401);

    await http().post('/api/auth/sign-out').set('Authorization', `Bearer ${second}`).expect(204);
    await http().get('/api/users/me').set('Authorization', `Bearer ${second}`).expect(401);
  });

  it('answers 201 and 409 to two concurrent sign-ups with one email', async () => {
    const body = { email: `student-${randomUUID()}@example.com`, password, displayName: 'Test Student', acceptedTerms: true };
    const statuses = (await Promise.all([1, 2].map(() => http().post('/api/auth/sign-up').send(body)))).map((r) => r.status);
    expect(statuses.sort()).toEqual([201, 409]);
  });

  it('persists sign-in attempt limits across separate app instances in PostgreSQL without locking out other accounts', async () => {
    vi.stubEnv('TRUST_PROXY', 'loopback');
    const firstApp = await bootApp();
    const secondApp = await bootApp();
    try {
      const targetEmail = `student-${randomUUID()}@example.com`;
      const otherEmail = `student-${randomUUID()}@example.com`;
      await request(firstApp.getHttpServer())
        .post('/api/auth/sign-up')
        .set('X-Forwarded-For', '198.51.100.21')
        .send({ email: targetEmail, password, displayName: 'Target', acceptedTerms: true })
        .expect(201);
      await request(firstApp.getHttpServer())
        .post('/api/auth/sign-up')
        .set('X-Forwarded-For', '198.51.100.22')
        .send({ email: otherEmail, password, displayName: 'Other', acceptedTerms: true })
        .expect(201);

      for (let i = 0; i < 6; i++) {
        await request(firstApp.getHttpServer())
          .post('/api/auth/sign-in')
          .set('X-Forwarded-For', '203.0.113.77')
          .send({ email: targetEmail, password: 'wrong password!' })
          .expect(401);
      }
      for (let i = 0; i < 4; i++) {
        await request(secondApp.getHttpServer())
          .post('/api/auth/sign-in')
          .set('X-Forwarded-For', '203.0.113.77')
          .send({ email: targetEmail, password: 'wrong password!' })
          .expect(401);
      }
      await request(secondApp.getHttpServer())
        .post('/api/auth/sign-in')
        .set('X-Forwarded-For', '203.0.113.77')
        .send({ email: targetEmail, password })
        .expect(429);

      await request(secondApp.getHttpServer())
        .post('/api/auth/sign-in')
        .set('X-Forwarded-For', '198.51.100.22')
        .send({ email: otherEmail, password })
        .expect(200);
    } finally {
      await firstApp.close();
      await secondApp.close();
    }
  });
});

describe('Refreshing with the token of a refresh whose answer was lost (e2e)', () => {
  let app: INestApplication;
  const clock = { at: new Date(), now: () => clock.at };
  const http = () => request(app.getHttpServer());
  const bearer = (token: string) => `Bearer ${token}`;
  const refresh = (token: string) => http().post('/api/auth/refresh').set('Authorization', bearer(token));
  const me = (token: string) => http().get('/api/users/me').set('Authorization', bearer(token));
  const later = (ms: number) => void (clock.at = new Date(clock.at.getTime() + ms));

  async function signUp(): Promise<string> {
    const body = { email: `student-${randomUUID()}@example.com`, password, displayName: 'Test Student', acceptedTerms: true };
    return (await http().post('/api/auth/sign-up').send(body).expect(201)).body.token;
  }

  async function rotatedPair(): Promise<{ previous: string; lost: string }> {
    const previous = await signUp();
    const lost = (await refresh(previous).expect(200)).body.token as string;
    return { previous, lost };
  }

  beforeAll(async () => {
    app = await bootApp((builder) => builder.overrideProvider(Clock).useValue(clock));
  });

  beforeEach(() => {
    clock.at = new Date();
  });

  afterAll(async () => {
    await app?.close();
  });

  it('keeps the student signed in when a reload repeats the refresh, and leaves one live token', async () => {
    const { previous, lost } = await rotatedPair();

    const again = await refresh(previous).expect(200);
    const current = again.body.token as string;

    await me(current).expect(200);
    await me(lost).expect(401);
    await me(previous).expect(401);
    await refresh(current).expect(200);
  });

  it('accepts the previous token on refresh only', async () => {
    const { previous, lost } = await rotatedPair();
    await me(previous).expect(401);
    await http().get('/api/auth/sessions').set('Authorization', bearer(previous)).expect(401);
    await me(lost).expect(200);
  });

  it('ends the grace REFRESH_GRACE_MS after the first rotation, however often the previous token is used', async () => {
    const { previous } = await rotatedPair();
    later(REFRESH_GRACE_MS - 1);
    await refresh(previous).expect(200);
    later(1);
    await refresh(previous).expect(401);
  });

  it('refuses the previous token inside the grace once the student signs out', async () => {
    const { previous, lost } = await rotatedPair();
    await http().post('/api/auth/sign-out').set('Authorization', bearer(lost)).expect(204);
    await refresh(previous).expect(401);
    await refresh(lost).expect(401);
  });

  it('refuses both tokens inside the grace once the session is revoked from another device', async () => {
    const { previous, lost } = await rotatedPair();
    const sessions = (await http().get('/api/auth/sessions').set('Authorization', bearer(lost)).expect(200)).body as { id: string; current: boolean }[];
    const { email } = (await me(lost).expect(200)).body as { email: string };
    const other = (await http().post('/api/auth/sign-in').send({ email, password }).expect(200)).body.token as string;
    const lostSession = sessions.find((session) => session.current)!;
    await http().delete(`/api/auth/sessions/${lostSession.id}`).set('Authorization', bearer(other)).expect(204);
    await refresh(previous).expect(401);
    await refresh(lost).expect(401);
  });

  it('refuses both tokens inside the grace once the student asks to delete the account', async () => {
    const { previous, lost } = await rotatedPair();
    await http().delete('/api/users/me').set('Authorization', bearer(lost)).send({ password }).expect(202);
    await refresh(previous).expect(401);
    await refresh(lost).expect(401);
  });
});

describe('Refreshing while another request changes the same session (e2e)', () => {
  const UNAUTHORIZED = { statusCode: 401, code: 'unauthorized', message: 'Unauthorized' };
  let app: INestApplication;
  let db: DataSource;
  const http = () => request(app.getHttpServer());
  const bearer = (token: string) => `Bearer ${token}`;
  const refresh = (token: string) => http().post('/api/auth/refresh').set('Authorization', bearer(token));
  const signOut = (token: string) => http().post('/api/auth/sign-out').set('Authorization', bearer(token));

  async function signUp(): Promise<string> {
    const body = { email: `student-${randomUUID()}@example.com`, password, displayName: 'Test Student', acceptedTerms: true };
    return (await http().post('/api/auth/sign-up').send(body).expect(201)).body.token as string;
  }

  async function sendQueuedBehindLockedSession(token: string, requests: (() => request.Test)[]): Promise<request.Response[]> {
    const holder = db.createQueryRunner();
    await holder.startTransaction();
    try {
      await holder.query('SELECT 1 FROM sessions WHERE token_hash = $1 FOR UPDATE', [hashToken(token)]);
      const pid = await backendPid(holder);
      const answers: Promise<request.Response>[] = [];
      for (const [index, send] of requests.entries()) {
        answers.push(Promise.resolve(send()));
        await waitUntilConnectionsQueuedBehind(db, pid, index + 1);
      }
      await holder.commitTransaction();
      return await Promise.all(answers);
    } finally {
      if (holder.isTransactionActive) await holder.rollbackTransaction();
      await holder.release();
    }
  }

  beforeAll(async () => {
    app = await bootApp();
    db = app.get(DataSource);
  });

  afterAll(async () => {
    await app?.close();
  });

  it('answers the first of two refreshes with the same token with a working token and refuses the second as unauthorized', async () => {
    const token = await signUp();

    const [first, second] = await sendQueuedBehindLockedSession(token, [() => refresh(token), () => refresh(token)]);

    expect(first!.status).toBe(200);
    expect(second!.status).toBe(401);
    expect(second!.body).toEqual(UNAUTHORIZED);
    await http().get('/api/users/me').set('Authorization', bearer(first!.body.token)).expect(200);
  });

  it('refuses as unauthorized a refresh that read the session before a sign-out revoked it', async () => {
    const token = await signUp();

    const [signedOut, refreshed] = await sendQueuedBehindLockedSession(token, [() => signOut(token), () => refresh(token)]);

    expect(signedOut!.status).toBe(204);
    expect(refreshed!.status).toBe(401);
    expect(refreshed!.body).toEqual(UNAUTHORIZED);
  });
});

describe('Removing sessions that can no longer sign anyone in (e2e)', () => {
  let app: INestApplication;
  let db: DataSource;
  const http = () => request(app.getHttpServer());
  const bearer = (token: string) => `Bearer ${token}`;

  beforeAll(async () => {
    app = await bootApp();
    db = app.get(DataSource);
  });

  afterAll(async () => {
    await app?.close();
  });

  it('removes expired, over-age and revoked rows, keeps the live ones, and a live session still works', async () => {
    const address = `student-${randomUUID()}@example.com`;
    const body = { email: address, password, displayName: 'Test Student', acceptedTerms: true };
    const live = (await http().post('/api/auth/sign-up').send(body).expect(201)).body.token as string;
    const signIn = async () => (await http().post('/api/auth/sign-in').send({ email: address, password }).expect(200)).body.token as string;
    const [expired, overAge, revoked] = [await signIn(), await signIn(), await signIn()];
    const userId = ((await db.query('SELECT id FROM users WHERE email = $1', [address])) as { id: string }[])[0]!.id;
    await db.query(`UPDATE sessions SET expires_at = now() - interval '1 minute' WHERE token_hash = encode(sha256($1::bytea), 'hex')`, [expired]);
    await db.query(`UPDATE sessions SET created_at = now() - interval '31 days' WHERE token_hash = encode(sha256($1::bytea), 'hex')`, [overAge]);
    await http().post('/api/auth/sign-out').set('Authorization', bearer(revoked)).expect(204);
    const rowsLeft = async () => ((await db.query('SELECT count(*)::int AS n FROM sessions WHERE user_id = $1', [userId])) as { n: number }[])[0]!.n;
    expect(await rowsLeft()).toBe(4);

    await app.get(AccountPurgeService, { strict: false }).removeDeadSessions();

    expect(await rowsLeft()).toBe(1);
    await http().get('/api/users/me').set('Authorization', bearer(live)).expect(200);
  });

  it('refuses to refresh a session past its 30-day maximum lifetime with 401 unauthorized', async () => {
    const body = { email: `student-${randomUUID()}@example.com`, password, displayName: 'Test Student', acceptedTerms: true };
    const overAge = (await http().post('/api/auth/sign-up').send(body).expect(201)).body.token as string;
    await db.query(`UPDATE sessions SET created_at = now() - interval '31 days' WHERE token_hash = encode(sha256($1::bytea), 'hex')`, [overAge]);

    const refused = await http().post('/api/auth/refresh').set('Authorization', bearer(overAge)).expect(401);

    expect(refused.body).toEqual({ statusCode: 401, code: 'unauthorized', message: 'Unauthorized' });
  });
});
