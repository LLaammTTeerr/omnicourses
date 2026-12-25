import { randomBytes, randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AccountPurgeService } from '../src/account/account-purge.service.js';
import { Clock } from '../src/config/clock.js';
import { grantGlobal, grantProgram } from './support/admin.js';
import { bootApp } from './support/app.js';
import { backendPid, waitUntilConnectionsQueuedBehind } from './support/locks.js';
import { PASSWORD as password, signedInUser } from './support/users.js';

const tag = randomBytes(3).toString('hex').toUpperCase();
const program = `ZZP${tag}`;
const code = (n: number) => `ZZ${tag}${String(n).padStart(2, '0')}`;

interface Catalog {
  programId: string;
  curriculum2030: string;
  group2030: string;
  group2031: string;
}

const course = (courseCode: string) => ({ kind: 'course', courseCode, requirementGroupId: null, credits: null });
const slot = (requirementGroupId: string, credits: number) => ({ kind: 'slot', courseCode: null, requirementGroupId, credits });

const OFFERED_YEAR = 2030;

const HOLD_PLAN_PLACEMENTS = 'SELECT 1 FROM plan_placements WHERE plan_id = $1 FOR UPDATE';
const HOLD_CURRICULUM = 'SELECT 1 FROM curriculums WHERE id = $1 FOR UPDATE';

const CLOCK_BEFORE_THE_2030_BOARDS = new Date('2029-06-01T05:00:00Z');

describe('Plans API against PostgreSQL (e2e)', () => {
  let app: INestApplication;
  let db: DataSource;
  let catalog: Catalog;
  const http = () => request(app.getHttpServer());

  async function student() {
    const { token, userId, email } = await signedInUser(app);
    const auth = { Authorization: `Bearer ${token}` };
    return { token, userId, email, auth };
  }

  const board = () => [
    { term: { year: 2030, number: 1 }, placements: [course(code(1)), course(code(2))] },
    { term: { year: 2030, number: 3 }, placements: [slot(catalog.group2030, 3), course(code(3))] },
  ];

  async function newPlan(auth: Record<string, string>, body: Record<string, unknown> = {}) {
    const response = await http().post('/api/plans').set(auth).send({ name: 'Main plan', programCode: program, cohortYear: 2030, ...body }).expect(201);
    return response.body;
  }

  async function deletableGroup() {
    const admin = await signedInUser(app);
    await grantProgram(db, admin.userId, catalog.programId);
    const [{ id }] = await db.query(`INSERT INTO requirement_groups (curriculum_id, name, kind, credits_total_min) VALUES ($1, $2, 'elective', 8) RETURNING id`, [catalog.curriculum2030, `Electives ${randomUUID()}`]);
    const deletion = () => http().delete(`/api/admin/programs/${catalog.programId}/cohorts/${catalog.curriculum2030}/requirement-groups/${id}`).set('Authorization', `Bearer ${admin.token}`);
    return { id: id as string, deletion };
  }

  async function deleteWhileWriteWaits(hold: { sql: string; id: string }, write: () => request.Test, deletion: () => request.Test) {
    const holder = db.createQueryRunner();
    await holder.startTransaction();
    try {
      await holder.query(hold.sql, [hold.id]);
      const written = Promise.resolve(write());
      await waitUntilConnectionsQueuedBehind(db, await backendPid(holder));
      const deleted = Promise.resolve(deletion());
      await waitUntilConnectionsQueuedBehind(db, await backendPid(holder), 2);
      await holder.commitTransaction();
      return { written: (await written).status, deleted: (await deleted).status };
    } finally {
      if (holder.isTransactionActive) await holder.rollbackTransaction();
      await holder.release();
    }
  }

  beforeAll(async () => {
    app = await bootApp((builder) => builder.overrideProvider(Clock).useValue({ now: () => CLOCK_BEFORE_THE_2030_BOARDS }));
    db = app.get(DataSource);
    const [{ id: programId }] = await db.query(`INSERT INTO programs (code, name_vi) VALUES ($1, 'Chương trình thử') RETURNING id`, [program]);
    const curriculum = async (year: number) =>
      (await db.query(`INSERT INTO curriculums (program_id, cohort_year, code, name_vi, offered) VALUES ($1, $2, $3, 'CTĐT thử', $4) RETURNING id`, [programId, year, `${program}${year}`, year === OFFERED_YEAR]))[0].id;
    const group = async (curriculumId: string) =>
      (await db.query(`INSERT INTO requirement_groups (curriculum_id, name, kind, credits_total_min) VALUES ($1, 'Electives', 'elective', 8) RETURNING id`, [curriculumId]))[0].id;
    const curriculum2030 = await curriculum(2030);
    catalog = { programId, curriculum2030, group2030: await group(curriculum2030), group2031: await group(await curriculum(2031)) };
    for (const n of [1, 2, 3, 4, 5]) await db.query(`INSERT INTO courses (code, name_vi, credits) VALUES ($1, 'Học phần thử', 4)`, [code(n)]);
  });

  afterAll(async () => {
    await app?.close();
  });

  it('creates, lists, reads, fills and renames a plan', async () => {
    const { auth } = await student();
    expect((await http().get('/api/plans').set(auth).expect(200)).body).toEqual({ plans: [] });

    const created = await newPlan(auth);
    expect(created).toMatchObject({ name: 'Main plan', curriculum: { code: `${program}2030`, programCode: program, cohortYear: 2030 }, terms: [] });
    expect(created.id).toMatch(/^[0-9a-f-]{36}$/);

    const filled = await http().put(`/api/plans/${created.id}/placements`).set(auth).send({ terms: [...board()].reverse() }).expect(200);
    expect(filled.body.terms).toEqual(board());
    expect(new Date(filled.body.updatedAt).getTime()).toBeGreaterThan(new Date(created.updatedAt).getTime());

    const renamed = await http().patch(`/api/plans/${created.id}`).set(auth).send({ name: '  Lighter load ' }).expect(200);
    expect(renamed.body).toMatchObject({ name: 'Lighter load', terms: board() });

    expect((await http().get(`/api/plans/${created.id}`).set(auth).expect(200)).body).toEqual(renamed.body);
    const { body } = await http().get('/api/plans').set(auth).expect(200);
    const { terms: _terms, ...summary } = renamed.body;
    const preview = { termCount: 2, courseCount: 3, slotCount: 1, firstTerm: { year: 2030, number: 1 }, lastTerm: { year: 2030, number: 3 } };
    expect(body).toEqual({ plans: [{ ...summary, preview }] });
  });

  it('creates a plan with its placements in one request (a generated plan, UC-07 step 10)', async () => {
    const { auth } = await student();
    const plan = await newPlan(auth, { terms: board() });
    expect(plan.terms).toEqual(board());
  });

  it('refuses a curriculum that does not exist and a bad name', async () => {
    const { auth } = await student();
    await http().post('/api/plans').set(auth).send({ name: 'x', programCode: program, cohortYear: 2099 }).expect(400);
    await http().post('/api/plans').set(auth).send({ name: '   ', programCode: program, cohortYear: 2030 }).expect(400);
    await http().post('/api/plans').set(auth).send({ name: 'x'.repeat(101), programCode: program, cohortYear: 2030 }).expect(400);
    expect((await http().get('/api/plans').set(auth).expect(200)).body.plans).toEqual([]);
  });

  it('refuses a new plan for a cohort onboarding does not offer, even one with a curriculum, and saves nothing', async () => {
    const { auth } = await student();
    for (const [programCode, cohortYear] of [[program, 2031], ['APCS', 2023]] as const) {
      const response = await http().post('/api/plans').set(auth).send({ name: 'x', programCode, cohortYear }).expect(400);
      expect(response.body.message).toBe(`Onboarding does not offer ${programCode} ${cohortYear} to students`);
      expect(response.body.code).toBe('program_not_offered');
    }
    expect((await http().get('/api/plans').set(auth).expect(200)).body.plans).toEqual([]);
  });

  it('keeps serving, editing and copying a plan saved earlier on a cohort onboarding no longer offers (#427)', async () => {
    const { auth, userId } = await student();
    const [{ id: curriculumId }] = await db.query('SELECT c.id FROM curriculums c JOIN programs p ON p.id = c.program_id WHERE p.code = $1 AND c.cohort_year = 2031', [program]);
    const [{ id }] = await db.query(`INSERT INTO plans (user_id, curriculum_id, name) VALUES ($1, $2, 'Older plan') RETURNING id`, [userId, curriculumId]);

    expect((await http().get(`/api/plans/${id}`).set(auth).expect(200)).body).toMatchObject({ id, curriculum: { programCode: program, cohortYear: 2031 }, terms: [] });
    expect((await http().get('/api/plans').set(auth).expect(200)).body.plans.map((p: { id: string }) => p.id)).toEqual([id]);
    await http().get(`/api/plans/${id}/issues`).set(auth).expect(200);
    expect((await http().patch(`/api/plans/${id}`).set(auth).send({ name: 'Renamed' }).expect(200)).body.name).toBe('Renamed');
    const terms = [{ term: { year: 2031, number: 1 }, placements: [course(code(1)), slot(catalog.group2031, 3)] }];
    expect((await http().put(`/api/plans/${id}/placements`).set(auth).send({ terms }).expect(200)).body.terms).toEqual(terms);

    const copy = (await http().post(`/api/plans/${id}/duplicate`).set(auth).send({}).expect(201)).body;
    expect(copy).toMatchObject({ name: 'Renamed', curriculum: { programCode: program, cohortYear: 2031 }, terms });
    expect((await http().get('/api/plans').set(auth).expect(200)).body.plans).toHaveLength(2);
    for (const planId of [id, copy.id]) await http().delete(`/api/plans/${planId}`).set(auth).expect(204);
  });

  it('replaces every placement at once, and a refused board changes nothing', async () => {
    const { auth } = await student();
    const plan = await newPlan(auth, { terms: board() });
    const put = (terms: unknown) => http().put(`/api/plans/${plan.id}/placements`).set(auth).send({ terms });

    const next = [{ term: { year: 2031, number: 2 }, placements: [course(code(4)), course(code(1))] }];
    expect((await put(next).expect(200)).body.terms).toEqual(next);

    const refused = [
      [{ term: { year: 2031, number: 1 }, placements: [course(code(2)), course('ZZNOSUCH99')] }],
      [{ term: { year: 2031, number: 1 }, placements: [course(code(2)), course('csc10001')] }],
      [{ term: { year: 2031, number: 1 }, placements: [slot(catalog.group2031, 3)] }],
      [{ term: { year: 2031, number: 1 }, placements: [slot(randomUUID(), 3)] }],
      [{ term: { year: 2031, number: 1 }, placements: [course(code(2))] }, { term: { year: 2031, number: 2 }, placements: [course(code(2))] }],
      [{ term: { year: 2031, number: 1 }, placements: [course(code(2))] }, { term: { year: 2031, number: 1 }, placements: [course(code(3))] }],
      [{ term: { year: 2031, number: 4 }, placements: [course(code(2))] }],
      [{ term: { year: 2031, number: 1 }, placements: [] }],
      [{ term: { year: 2031, number: 1 }, placements: [{ ...course(code(2)), credits: 4 }] }],
      [{ term: { year: 2031, number: 1 }, placements: [{ ...slot(catalog.group2030, 3), courseCode: code(2) }] }],
      [{ term: { year: 2031, number: 1 }, placements: [slot(catalog.group2030, 0)] }],
      [{ placements: [course(code(2))] }],
    ];
    for (const terms of refused) await put(terms).expect(400);
    await http().put(`/api/plans/${plan.id}/placements`).set(auth).send({}).expect(400);

    const after = (await http().get(`/api/plans/${plan.id}`).set(auth).expect(200)).body;
    expect(after.terms).toEqual(next);
  });

  it.each([
    ['an empty list as a board term', () => [[]], 'each value in terms must be an object'],
    ['a list holding a board term', () => [[board()[0]]], 'each value in terms must be an object'],
    ['an empty list as a term', () => [{ ...board()[0], term: [] }], 'terms.0.term must be an object'],
    ['a list holding a term', () => [{ ...board()[0], term: [board()[0]!.term] }], 'terms.0.term must be an object'],
    ['an empty list as a placement', () => [{ ...board()[0], placements: [[]] }], 'terms.0.each value in placements must be an object'],
    ['a list holding a placement', () => [{ ...board()[0], placements: [[course(code(1))]] }], 'terms.0.each value in placements must be an object'],
  ])('answers 400 to %s wherever a board is sent, and keeps the saved one', async (_, terms, message) => {
    const { auth } = await student();
    const plan = await newPlan(auth, { terms: board() });
    const placement = course(code(4));
    const sends = [
      () => http().post('/api/plans').set(auth).send({ name: 'Second', programCode: program, cohortYear: 2030, terms: terms() }),
      () => http().put(`/api/plans/${plan.id}/placements`).set(auth).send({ terms: terms() }),
      () => http().post(`/api/plans/${plan.id}/issues`).set(auth).send({ terms: terms() }),
      () => http().post(`/api/plans/${plan.id}/issues/drops`).set(auth).send({ terms: terms(), placement, targets: [board()[0]!.term] }),
    ];
    for (const send of sends) expect((await send().expect(400)).body.message).toEqual([message]);

    expect((await http().get('/api/plans').set(auth).expect(200)).body.plans).toHaveLength(1);
    expect((await http().get(`/api/plans/${plan.id}`).set(auth).expect(200)).body.terms).toEqual(board());
  });

  it.each([
    ['an empty list as the dropped placement', { placement: [] }, 'placement must be an object'],
    ['an empty list as a target term', { targets: [[]] }, 'each value in targets must be an object'],
  ])('answers 400 to a drop preview with %s', async (_, sent, message) => {
    const { auth } = await student();
    const plan = await newPlan(auth);
    const body = { terms: [], placement: course(code(4)), targets: [{ year: 2030, number: 1 }], ...sent };
    expect((await http().post(`/api/plans/${plan.id}/issues/drops`).set(auth).send(body).expect(400)).body.message).toEqual([message]);
  });

  it('empties a plan with an empty board', async () => {
    const { auth } = await student();
    const plan = await newPlan(auth, { terms: board() });
    expect((await http().put(`/api/plans/${plan.id}/placements`).set(auth).send({ terms: [] }).expect(200)).body.terms).toEqual([]);
  });

  it('keeps a placement owned by its plan’s student, even past the API', async () => {
    const owner = await student();
    const other = await student();
    const plan = await newPlan(owner.auth);
    await expect(
      db.query(`INSERT INTO plan_placements (plan_id, user_id, term_year, term_number, position, course_code) VALUES ($1, $2, 2030, 1, 0, $3)`, [plan.id, other.userId, code(1)]),
    ).rejects.toThrow(/plan_placements_plan_fkey/);
    await expect(
      db.query(`INSERT INTO plan_placements (plan_id, user_id, term_year, term_number, position, course_code, slot_credits) VALUES ($1, $2, 2030, 1, 0, $3, 3)`, [plan.id, owner.userId, code(1)]),
    ).rejects.toThrow(/ck_plan_placements_slot_credits/);
  });

  it('duplicates a plan into an independent copy', async () => {
    const { auth } = await student();
    const original = await newPlan(auth, { terms: board() });
    const copy = (await http().post(`/api/plans/${original.id}/duplicate`).set(auth).send({ name: 'What if' }).expect(201)).body;
    expect(copy.id).not.toBe(original.id);
    expect(copy).toMatchObject({ name: 'What if', curriculum: original.curriculum, terms: board() });

    const sameName = (await http().post(`/api/plans/${original.id}/duplicate`).set(auth).send({}).expect(201)).body;
    expect(sameName.name).toBe('Main plan');

    await http().put(`/api/plans/${copy.id}/placements`).set(auth).send({ terms: [] }).expect(200);
    expect((await http().get(`/api/plans/${original.id}`).set(auth).expect(200)).body.terms).toEqual(board());
    expect((await http().get('/api/plans').set(auth).expect(200)).body.plans.map((p: { id: string }) => p.id)).toEqual([original.id, copy.id, sameName.id]);
  });

  it('deletes a plan with its placements', async () => {
    const { auth } = await student();
    const plan = await newPlan(auth, { terms: board() });
    const kept = await newPlan(auth, { name: 'Kept' });
    await http().delete(`/api/plans/${plan.id}`).set(auth).expect(204);
    await http().get(`/api/plans/${plan.id}`).set(auth).expect(404);
    await http().delete(`/api/plans/${plan.id}`).set(auth).expect(404);
    expect(await db.query('SELECT 1 FROM plan_placements WHERE plan_id = $1', [plan.id])).toEqual([]);
    expect((await http().get('/api/plans').set(auth).expect(200)).body.plans.map((p: { id: string }) => p.id)).toEqual([kept.id]);
  });

  it("answers 404 for another student's plan, as for one that does not exist, and changes nothing", async () => {
    const owner = await student();
    const plan = await newPlan(owner.auth, { terms: board() });
    const intruder = await student();
    const missing = randomUUID();
    for (const id of [plan.id, missing, 'not-a-uuid']) {
      const answers = [
        await http().get(`/api/plans/${id}`).set(intruder.auth),
        await http().patch(`/api/plans/${id}`).set(intruder.auth).send({ name: 'Mine now' }),
        await http().put(`/api/plans/${id}/placements`).set(intruder.auth).send({ terms: [] }),
        await http().post(`/api/plans/${id}/duplicate`).set(intruder.auth).send({}),
        await http().delete(`/api/plans/${id}`).set(intruder.auth),
      ];
      for (const response of answers) expect([response.status, response.body.message]).toEqual([404, 'No plan with this id']);
    }
    expect((await http().get('/api/plans').set(intruder.auth).expect(200)).body.plans).toEqual([]);
    expect((await http().get(`/api/plans/${plan.id}`).set(owner.auth).expect(200)).body).toMatchObject({ name: 'Main plan', terms: board() });
  });

  it('answers 401 to a signed-out request', async () => {
    const id = randomUUID();
    await http().get('/api/plans').expect(401);
    await http().post('/api/plans').send({ name: 'x', programCode: program, cohortYear: 2030 }).expect(401);
    await http().get(`/api/plans/${id}`).expect(401);
    await http().patch(`/api/plans/${id}`).send({ name: 'x' }).expect(401);
    await http().put(`/api/plans/${id}/placements`).send({ terms: [] }).expect(401);
    await http().post(`/api/plans/${id}/duplicate`).send({}).expect(401);
    await http().delete(`/api/plans/${id}`).expect(401);
  });

  it('exports the plans with the account and purges them with it (ADR 0004)', async () => {
    const { auth, userId } = await student();
    const plan = await newPlan(auth, { terms: board() });

    const { body } = await http().get('/api/users/me/export').set(auth).expect(200);
    expect(body.tables.plans).toEqual([expect.objectContaining({ id: plan.id, user_id: userId, name: 'Main plan' })]);
    expect(body.tables.plan_placements).toHaveLength(4);
    expect(body.tables.plan_placements.every((p: { plan_id: string; user_id: string }) => p.plan_id === plan.id && p.user_id === userId)).toBe(true);

    await http().delete('/api/users/me').set(auth).send({ password }).expect(202);
    await db.query(`UPDATE users SET purge_after = now() - interval '1 minute' WHERE id = $1`, [userId]);
    await app.get(AccountPurgeService, { strict: false }).purge();
    expect(await db.query('SELECT 1 FROM plans WHERE user_id = $1', [userId])).toEqual([]);
    expect(await db.query('SELECT 1 FROM plan_placements WHERE user_id = $1', [userId])).toEqual([]);
  });

  it('refuses a board built from an older copy of the plan, so two devices never overwrite each other unnoticed (#531)', async () => {
    const { auth } = await student();
    const { id } = await newPlan(auth);
    const loaded = (await http().get(`/api/plans/${id}`).set(auth).expect(200)).body;
    const put = (placed: string, expectedUpdatedAt?: unknown) =>
      http().put(`/api/plans/${id}/placements`).set(auth).send({ terms: [{ term: { year: 2030, number: 1 }, placements: [course(placed)] }], expectedUpdatedAt });

    const laptop = (await put(code(1), loaded.updatedAt).expect(200)).body;
    const phone = await put(code(2), loaded.updatedAt).expect(409);
    expect(phone.body).toMatchObject({ statusCode: 409, code: 'plan_changed' });
    expect((await http().get(`/api/plans/${id}`).set(auth).expect(200)).body.terms).toEqual(laptop.terms);

    const again = (await put(code(2), laptop.updatedAt).expect(200)).body;
    expect(again.updatedAt).not.toBe(laptop.updatedAt);
    await http().patch(`/api/plans/${id}`).set(auth).send({ name: 'Renamed' }).expect(200);
    await put(code(1), again.updatedAt).expect(409);
    for (const unreadable of ['yesterday', { valueOf: 1 }, { toString: 1 }]) await put(code(1), unreadable).expect(400);
    await put(code(1)).expect(200);
  });

  it('lets only one of two saves sent together from the same copy through (#531)', async () => {
    const { auth } = await student();
    const plan = await newPlan(auth);
    const put = (placed: string) =>
      http().put(`/api/plans/${plan.id}/placements`).set(auth).send({ terms: [{ term: { year: 2030, number: 1 }, placements: [course(placed)] }], expectedUpdatedAt: plan.updatedAt });
    const answers = await Promise.all([put(code(1)), put(code(2))]);
    expect(answers.map((r) => r.status).sort()).toEqual([200, 409]);
    const { body } = await http().get(`/api/plans/${plan.id}`).set(auth).expect(200);
    expect(body.terms).toEqual(answers.find((r) => r.status === 200)!.body.terms);
  });

  it('keeps a curriculum and a requirement group that a plan uses from being deleted (ADR 0011)', async () => {
    const { auth } = await student();
    await newPlan(auth, { terms: board() });
    await expect(db.query('DELETE FROM requirement_groups WHERE id = $1', [catalog.group2030])).rejects.toThrow(/plan_placements_requirement_group_id_fkey/);
    await expect(db.query('DELETE FROM curriculums WHERE code = $1', [`${program}2030`])).rejects.toThrow(/plans_curriculum_id_fkey|plan_placements_requirement_group_id_fkey/);
  });

  it('keeps a catalog delete from passing a board save that has checked the course, so the delete answers 409', async () => {
    const admin = await signedInUser(app);
    await grantGlobal(db, admin.userId, 'catalog_maintainer');
    const { auth } = await student();
    const term = { year: 2030, number: 1 };
    const plan = await newPlan(auth, { terms: [{ term, placements: [course(code(1))] }] });

    const statuses = await deleteWhileWriteWaits(
      { sql: HOLD_PLAN_PLACEMENTS, id: plan.id },
      () => http().put(`/api/plans/${plan.id}/placements`).set(auth).send({ terms: [{ term, placements: [course(code(1)), course(code(5))] }] }),
      () => http().delete(`/api/admin/catalog/courses/${code(5)}`).set('Authorization', `Bearer ${admin.token}`),
    );
    expect(statuses).toEqual({ written: 200, deleted: 409 });
    expect(await db.query('SELECT 1 FROM courses WHERE code = $1', [code(5)])).toHaveLength(1);
  });

  it('keeps a group delete from passing a board save that has checked the group, so the delete answers 409', async () => {
    const group = await deletableGroup();
    const { auth } = await student();
    const term = { year: 2030, number: 1 };
    const plan = await newPlan(auth, { terms: [{ term, placements: [course(code(1))] }] });

    const statuses = await deleteWhileWriteWaits(
      { sql: HOLD_PLAN_PLACEMENTS, id: plan.id },
      () => http().put(`/api/plans/${plan.id}/placements`).set(auth).send({ terms: [{ term, placements: [course(code(1)), slot(group.id, 3)] }] }),
      group.deletion,
    );
    expect(statuses).toEqual({ written: 200, deleted: 409 });
    expect(await db.query('SELECT 1 FROM requirement_groups WHERE id = $1', [group.id])).toHaveLength(1);
  });

  it('keeps a group delete from passing a plan create that has checked the group, so the delete answers 409', async () => {
    const group = await deletableGroup();
    const { auth } = await student();
    const terms = [{ term: { year: 2030, number: 1 }, placements: [slot(group.id, 3)] }];

    const statuses = await deleteWhileWriteWaits(
      { sql: HOLD_CURRICULUM, id: catalog.curriculum2030 },
      () => http().post('/api/plans').set(auth).send({ name: 'Main plan', programCode: program, cohortYear: OFFERED_YEAR, terms }),
      group.deletion,
    );
    expect(statuses).toEqual({ written: 201, deleted: 409 });
    expect(await db.query('SELECT 1 FROM requirement_groups WHERE id = $1', [group.id])).toHaveLength(1);
  });
});
