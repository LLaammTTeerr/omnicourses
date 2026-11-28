import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { bootApp } from './support/app.js';
import { UNCODED_BODY_PARSER_REFUSAL } from './support/coded-errors.js';

const SIGN_IN_LIMIT = 10;
const OVER_BODY_LIMIT_BYTES = 200_000;

describe('Errors the framework makes itself (e2e)', () => {
  let app: INestApplication;
  const http = () => request(app.getHttpServer());

  beforeAll(async () => {
    app = await bootApp();
  });

  afterAll(async () => {
    await app?.close();
  });

  it('gives an unknown route not_found and keeps its message', async () => {
    const { body } = await http().get('/api/no-such-route').expect(404);
    expect(body).toEqual({ statusCode: 404, code: 'not_found', message: 'Cannot GET /api/no-such-route' });
  });

  it('gives malformed JSON bad_request', async () => {
    const { body } = await http().post('/api/auth/sign-in').set('Content-Type', 'application/json').send('{"email":').expect(400);
    expect([body.statusCode, body.code, typeof body.message, body.error]).toEqual([400, 'bad_request', 'string', undefined]);
  });

  it('leaves a body over the limit with the body parser\'s answer, which the open CSV import pull request pins', async () => {
    const { body } = await http().post('/api/auth/sign-in').send({ email: 'x'.repeat(OVER_BODY_LIMIT_BYTES), password: 'x' }).expect(413);
    expect(body).toEqual(UNCODED_BODY_PARSER_REFUSAL);
  });

  it('gives the validation pipe validation_failed and keeps its messages as a list', async () => {
    const { body } = await http().post('/api/auth/sign-in').send({}).expect(400);
    expect(body.code).toBe('validation_failed');
    expect(body.message).toEqual(expect.arrayContaining([expect.any(String)]));
    expect(body.error).toBeUndefined();
  });

  it('gives a throttled sign-in too_many_requests', async () => {
    for (let i = 1; i < SIGN_IN_LIMIT; i++) await http().post('/api/auth/sign-in').send({});
    const { body } = await http().post('/api/auth/sign-in').send({}).expect(429);
    expect(body).toEqual({ statusCode: 429, code: 'too_many_requests', message: 'ThrottlerException: Too Many Requests' });
  });
});
