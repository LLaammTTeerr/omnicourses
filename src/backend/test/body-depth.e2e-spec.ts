import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { grantGlobal } from './support/admin.js';
import { bootApp } from './support/app.js';
import { PASSWORD, signedInUser } from './support/users.js';

const DEPTH_LIMIT = 32;
const FAR_OVER_THE_LIMIT = 5_000;
const OVER_THE_APP_PARSER_BYTES = 200_000;
const TOO_DEEP = { statusCode: 400, code: 'validation_failed', message: `The request body is nested more than ${DEPTH_LIMIT} levels deep` };

const arrays = (levels: number) => '['.repeat(levels) + ']'.repeat(levels);
const objects = (levels: number) => '{"a":'.repeat(levels) + '1' + '}'.repeat(levels);
const mixed = (levels: number) => '[{"a":'.repeat(levels / 2) + '1' + '}]'.repeat(levels / 2);
const bodyHolding = (value: string, filler = '') => `{"filler":"${filler}","x":${value}}`;

describe('A deeply nested request body (e2e)', () => {
  let app: INestApplication;
  const send = (method: 'post' | 'patch', path: string, body: string, token?: string) => {
    const test = request(app.getHttpServer())[method](path).set('Content-Type', 'application/json');
    return (token ? test.set('Authorization', `Bearer ${token}`) : test).send(body);
  };

  beforeAll(async () => {
    app = await bootApp();
  });

  afterAll(async () => {
    await app?.close();
  });

  it.each([
    ['arrays', arrays(FAR_OVER_THE_LIMIT)],
    ['objects', objects(FAR_OVER_THE_LIMIT)],
    ['arrays and objects', mixed(FAR_OVER_THE_LIMIT)],
    ['one level over the limit', arrays(DEPTH_LIMIT)],
  ])('answers 400 to a signed-out sign-in body of %s', async (_shape, value) => {
    expect((await send('post', '/api/auth/sign-in', bodyHolding(value)).expect(400)).body).toEqual(TOO_DEEP);
  });

  it('answers 400 to a body that is itself a deep list', async () => {
    expect((await send('post', '/api/auth/sign-up', arrays(FAR_OVER_THE_LIMIT)).expect(400)).body).toEqual(TOO_DEEP);
  });

  it('answers 400 on a signed-in route', async () => {
    const { token } = await signedInUser(app);
    expect((await send('patch', '/api/users/me', bodyHolding(arrays(FAR_OVER_THE_LIMIT)), token).expect(400)).body).toEqual(TOO_DEEP);
  });

  it('answers 400 on an import route, to a body only the import parser takes', async () => {
    const { token, userId } = await signedInUser(app);
    await grantGlobal(app.get(DataSource), userId, 'catalog_maintainer');
    const body = bodyHolding(arrays(FAR_OVER_THE_LIMIT), 'a'.repeat(OVER_THE_APP_PARSER_BYTES));
    expect((await send('post', '/api/admin/catalog/imports/preview', body, token).expect(400)).body).toEqual(TOO_DEEP);
  });

  it.each([
    ['arrays', arrays(DEPTH_LIMIT - 1)],
    ['arrays and objects', mixed(DEPTH_LIMIT - 2)],
  ])('takes a body of %s up to the limit', async (_shape, value) => {
    const account = { email: `e2e-${randomUUID()}@example.com`, password: PASSWORD, displayName: 'Test Student', acceptedTerms: true };
    await send('post', '/api/auth/sign-up', JSON.stringify(account).replace('{', `{"x":${value},`)).expect(201);
  });
});
