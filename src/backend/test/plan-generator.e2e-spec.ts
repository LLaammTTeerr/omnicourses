import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Clock } from '../src/config/clock.js';
import { bootApp } from './support/app.js';
import { signedInUser } from './support/users.js';

const TODAY = new Date('2026-12-07T05:00:00Z');
const goal = { targetGraduationTerm: { year: 2028, number: 3 }, creditsPerTerm: 18, coursesToTake: ['ZZ101'], coursesToAvoid: ['ZZ202'] };

describe('POST /api/plans/generate (e2e)', () => {
  let app: INestApplication;
  let auth: Record<string, string>;
  const generate = (body: unknown, headers = auth) => request(app.getHttpServer()).post('/api/plans/generate').set(headers).send(body as object);

  beforeAll(async () => {
    app = await bootApp((builder) => builder.overrideProvider(Clock).useValue({ now: () => TODAY }));
    auth = { Authorization: `Bearer ${(await signedInUser(app)).token}` };
  });

  afterAll(async () => {
    await app?.close();
  });

  it('needs a signed-in student', async () => {
    await generate(goal, {}).expect(401);
  });

  it.each([
    ['a course both to take and to avoid', { ...goal, coursesToAvoid: ['ZZ101'] }, { field: 'coursesToAvoid', rule: 'notInCoursesToTake' }],
    ['a target before the current term', { ...goal, targetGraduationTerm: { year: 2025, number: 3 } }, { field: 'targetGraduationTerm', rule: 'inGoalTermWindow' }],
    ['the internship term, not in the contract yet', { ...goal, internshipTerm: null }, { field: 'internshipTerm', rule: 'whitelistValidation' }],
  ])('answers 400 validation_failed for %s', async (_, body, fieldError) => {
    const { body: error } = await generate(body).expect(400);
    expect(error).toMatchObject({ statusCode: 400, code: 'validation_failed', fieldErrors: [expect.objectContaining(fieldError)] });
  });

  it('answers 501 plan_generator_not_built for a valid goal until the planner ships', async () => {
    const { body } = await generate(goal).expect(501);
    expect(body).toMatchObject({ statusCode: 501, code: 'plan_generator_not_built' });
  });
});
