import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterEach, describe, it, vi } from 'vitest';
import { configureApp } from './bootstrap.js';

const { SMALL_LIMIT_BYTES } = vi.hoisted(() => ({ SMALL_LIMIT_BYTES: 1024 }));
vi.mock('./common/body-limits.js', () => ({ JSON_BODY_LIMIT_BYTES: SMALL_LIMIT_BYTES }));

const EMPTY_PAD = JSON.stringify({ pad: '' });
const jsonOfLength = (bytes: number): string => JSON.stringify({ pad: 'x'.repeat(bytes - EMPTY_PAD.length) });

describe('the JSON body parser', () => {
  let app: INestApplication | undefined;

  afterEach(async () => {
    await app?.close();
    app = undefined;
  });

  it('takes its limit from JSON_BODY_LIMIT_BYTES, the constant the import body gate checks', async () => {
    app = (await Test.createTestingModule({}).compile()).createNestApplication();
    configureApp(app);
    await app.init();
    const post = (body: string) => request(app!.getHttpServer()).post('/api/anything').set('Content-Type', 'application/json').send(body);

    await post(jsonOfLength(SMALL_LIMIT_BYTES)).expect(404);
    await post(jsonOfLength(SMALL_LIMIT_BYTES + 1)).expect(413);
  });
});
