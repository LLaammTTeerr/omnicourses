import { randomBytes, randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthService } from '../src/auth/auth.service.js';
import { ADDRESS_FLOOD_CEILING, DROP_PREVIEW_LIMIT, PASSWORD_ATTEMPTS, REQUESTER_LIMIT } from '../src/auth/rate-limits.js';
import { bootApp } from './support/app.js';
import { signedInUser } from './support/users.js';

describe('Rate limits (e2e)', () => {
  let app: INestApplication;
  const http = () => request(app.getHttpServer());

  beforeAll(async () => {
    app = await bootApp();
  });

  afterAll(async () => {
    await app?.close();
  });

  it('refuses the 11th sign-in within a minute', async () => {
    for (let i = 0; i < 10; i++) await http().post('/api/auth/sign-in').send({}).expect(400);
    await http().post('/api/auth/sign-in').send({}).expect(429);
  });

  it('refuses the 121st request within a minute on a route without a password', async () => {
    for (let i = 0; i < 120; i++) await http().get('/api/health').expect(200);
    await http().get('/api/health').expect(429);
  });

  it('counts each route on its own: the 121st save of a plan is refused while the plan list still answers (issue #117)', async () => {
    const { token } = await signedInUser(app);
    const auth = { Authorization: `Bearer ${token}` };
    const save = () => http().put(`/api/plans/${randomUUID()}/placements`).set(auth).send({ terms: [] });
    for (let i = 0; i < 120; i++) await save().expect(404);
    await save().expect(429);
    await http().get('/api/plans').set(auth).expect(200);
  });

  it('refuses a student the drag preview past its own lower limit, while the one-board check still answers', async () => {
    const { token } = await signedInUser(app);
    const auth = { Authorization: `Bearer ${token}` };
    const plan = `/api/plans/${randomUUID()}`;
    const dropPreview = () => http().post(`${plan}/issues/drops`).set(auth).send({});
    for (let i = 0; i < DROP_PREVIEW_LIMIT.limit; i++) await dropPreview().expect(400);
    await dropPreview().expect(429);
    await http().post(`${plan}/issues`).set(auth).send({}).expect(400);
  });

  it('refuses the 121st guess of a shared-plan link within a minute', async () => {
    const guess = () => http().get(`/api/shared-plans/${randomBytes(32).toString('base64url')}`);
    for (let i = 0; i < 120; i++) await guess().expect(404);
    const refused = await guess().expect(429);
    expect(refused.headers['x-robots-tag']).toBe('noindex, nofollow');
    expect(refused.headers['cache-control']).toBe('no-store');
  });
});

describe('Rate limits per student behind one campus address (e2e)', () => {
  const CAMPUS = '203.0.113.50';
  const ELSEWHERE = '198.51.100.20';
  const FLOOD_PAST_THE_CEILING = 50;
  let app: INestApplication;

  beforeEach(async () => {
    vi.stubEnv('TRUST_PROXY', 'loopback');
    app = await bootApp();
  });

  afterEach(async () => {
    await app?.close();
    vi.unstubAllEnvs();
  });

  const send = (from: string, method: 'put' | 'delete' | 'post', path: string, token: string) =>
    request(app.getHttpServer())[method](path).set('X-Forwarded-For', from).set('Authorization', `Bearer ${token}`);
  const save = (token: string, from = CAMPUS) => send(from, 'put', `/api/plans/${randomUUID()}/placements`, token).send({ terms: [] });
  const deleteAccount = (token: string) => send(CAMPUS, 'delete', '/api/users/me', token).send({ password: 'wrong password!' });

  it('gives each signed-in student their own 120 saves a minute', async () => {
    const [first, second] = [await signedInUser(app), await signedInUser(app)];
    for (let i = 0; i < REQUESTER_LIMIT.limit; i++) await save(first.token).expect(404);
    await save(first.token).expect(429);
    for (let i = 0; i < REQUESTER_LIMIT.limit; i++) await save(second.token).expect(404);
    await save(second.token).expect(429);
  });

  it('stops a flood of bad tokens from one address at the ceiling, for the students behind it too', async () => {
    const { token } = await signedInUser(app);
    const badToken = () => randomBytes(32).toString('base64url');
    for (let i = 0; i < ADDRESS_FLOOD_CEILING.limit; i++) await save(badToken()).expect(401);
    const { body, headers } = await save(badToken()).expect(429);
    expect(body.code).toBe('too_many_requests');
    expect(Number(headers['retry-after'])).toBeGreaterThan(0);
    await save(token).expect(429);
    await save(token, ELSEWHERE).expect(404);
  });

  it('stops a flood of bad tokens on an import route at the ceiling, with no session lookup once it answers 429', async () => {
    const lookups = vi.spyOn(app.get(AuthService), 'authenticate');
    const badToken = () => randomBytes(32).toString('base64url');
    const preview = () => send(CAMPUS, 'post', '/api/admin/catalog/imports/preview', badToken()).send({});
    for (let i = 0; i < ADDRESS_FLOOD_CEILING.limit; i++) await preview().expect(401);
    for (let i = 0; i < FLOOD_PAST_THE_CEILING; i++) await preview().expect(429);
    expect(lookups).toHaveBeenCalledTimes(ADDRESS_FLOOD_CEILING.limit);
  });

  it('keeps the password limit per address: students behind one address share its ten attempts', async () => {
    const [first, second] = [await signedInUser(app), await signedInUser(app)];
    const half = PASSWORD_ATTEMPTS.limit / 2;
    for (let i = 0; i < half; i++) await deleteAccount(first.token).expect(403);
    for (let i = 0; i < half; i++) await deleteAccount(second.token).expect(403);
    const refused = await deleteAccount(second.token).expect(429);
    expect(refused.body.code).toBe('too_many_requests');
    expect(Number(refused.headers['retry-after'])).toBeGreaterThan(0);
  });
});

describe('Rate limits behind a proxy (e2e)', () => {
  afterEach(() => vi.unstubAllEnvs());

  const signIn = (app: INestApplication, ip: string) =>
    request(app.getHttpServer()).post('/api/auth/sign-in').set('X-Forwarded-For', ip).send({});

  it('counts each forwarded visitor separately when TRUST_PROXY=loopback', async () => {
    vi.stubEnv('TRUST_PROXY', 'loopback');
    const app = await bootApp();
    try {
      for (let i = 0; i < 11; i++) await signIn(app, `203.0.113.${i + 1}`).expect(400);
      for (let i = 0; i < 10; i++) await signIn(app, '198.51.100.7').expect(400);
      await signIn(app, '198.51.100.7').expect(429);
    } finally {
      await app.close();
    }
  });

  it('ignores X-Forwarded-For when TRUST_PROXY is unset', async () => {
    const app = await bootApp();
    try {
      for (let i = 0; i < 10; i++) await signIn(app, `203.0.113.${i + 1}`).expect(400);
      await signIn(app, '203.0.113.99').expect(429);
    } finally {
      await app.close();
    }
  });
});

describe('Rate limits read by a screen served from another origin (e2e)', () => {
  const SCREEN = 'https://omnicourse.example';
  let app: INestApplication;

  beforeAll(async () => {
    vi.stubEnv('CORS_ORIGIN', SCREEN);
    app = await bootApp();
  });

  afterAll(async () => {
    await app?.close();
    vi.unstubAllEnvs();
  });

  it('lets the allowed origin read the Retry-After of a refused drag preview (#639)', async () => {
    const { token } = await signedInUser(app);
    const dropPreview = () =>
      request(app.getHttpServer()).post(`/api/plans/${randomUUID()}/issues/drops`).set('Origin', SCREEN).set('Authorization', `Bearer ${token}`).send({});
    for (let i = 0; i < DROP_PREVIEW_LIMIT.limit; i++) await dropPreview().expect(400);
    const refused = await dropPreview().expect(429);
    expect(refused.headers['access-control-allow-origin']).toBe(SCREEN);
    expect(refused.headers['access-control-expose-headers']).toBe('Retry-After');
    expect(Number(refused.headers['retry-after'])).toBeGreaterThan(0);
  });
});
