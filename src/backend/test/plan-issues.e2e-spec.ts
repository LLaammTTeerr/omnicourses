import { randomBytes, randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Clock } from '../src/config/clock.js';
import { bootApp } from './support/app.js';
import { signedInUser } from './support/users.js';

const tag = randomBytes(3).toString('hex').toUpperCase();
const program = `ZZI${tag}`;
const code = (n: number) => `ZZI${tag}${n}`;

const course = (courseCode: string) => ({ kind: 'course', courseCode, requirementGroupId: null, credits: null });
const slot = (requirementGroupId: string, credits: number) => ({ kind: 'slot', courseCode: null, requirementGroupId, credits });
const brief = (issues: { code: string; courseCode: string | null; term: { year: number; number: number } | null }[]) =>
  issues.map((i) => [i.code, i.courseCode, i.term ? `${i.term.year}-${i.term.number}` : null].join(' '));

const CLOCK_BEFORE_THE_2030_BOARDS = new Date('2029-06-01T05:00:00Z');
const NOON_IN_VIETNAM = 'T05:00:00Z';

describe('Plan issues API (e2e)', () => {
  let app: INestApplication;
  let db: DataSource;
  let electives: string;
  let now = CLOCK_BEFORE_THE_2030_BOARDS;
  const http = () => request(app.getHttpServer());

  async function student() {
    const { token } = await signedInUser(app);
    return { Authorization: `Bearer ${token}` };
  }

  async function newPlan(auth: Record<string, string>, terms: unknown[]) {
    return (await http().post('/api/plans').set(auth).send({ name: 'Main plan', programCode: program, cohortYear: 2030, terms }).expect(201)).body;
  }

  beforeAll(async () => {
    app = await bootApp((builder) => builder.overrideProvider(Clock).useValue({ now: () => now }));
    db = app.get(DataSource);
    const [{ id: programId }] = await db.query(`INSERT INTO programs (code, name_vi, training_type) VALUES ($1, 'Chương trình thử', 'advanced') RETURNING id`, [program]);
    const [{ id: curriculumId }] = await db.query(
      `INSERT INTO curriculums (program_id, cohort_year, code, name_vi, total_credits_min, offered) VALUES ($1, 2030, $2, 'CTĐT thử', 16, true) RETURNING id`,
      [programId, `${program}2030`],
    );
    for (const n of [1, 2, 3, 4, 5, 6]) await db.query(`INSERT INTO courses (code, name_vi, credits) VALUES ($1, 'Học phần thử', 4)`, [code(n)]);
    const group = async (name: string, kind: string, total: number | null, min: number | null, members: number[]) => {
      const [{ id }] = await db.query(
        `INSERT INTO requirement_groups (curriculum_id, name, kind, credits_total, credits_total_min) VALUES ($1, $2, $3, $4, $5) RETURNING id`,
        [curriculumId, name, kind, total, min],
      );
      for (const n of members) await db.query(`INSERT INTO requirement_group_courses (requirement_group_id, course_code) VALUES ($1, $2)`, [id, code(n)]);
      return id as string;
    };
    await group('Core', 'compulsory', 8, null, [1, 2]);
    electives = await group('Electives', 'elective', null, 8, [3, 4, 5]);
    for (const n of [1, 2]) await db.query(`INSERT INTO course_prerequisite_lists (curriculum_id, course_code) VALUES ($1, $2)`, [curriculumId, code(n)]);
    await db.query(`INSERT INTO course_prerequisites (curriculum_id, course_code, prerequisite_code) VALUES ($1, $2, $3)`, [curriculumId, code(2), code(1)]);
    for (const [n, t] of [[1, 1], [2, 2], [3, 1], [3, 2], [3, 3]] as const) {
      await db.query(`INSERT INTO course_offering_terms (curriculum_id, course_code, term_number) VALUES ($1, $2, $3)`, [curriculumId, code(n), t]);
    }
  });

  afterAll(async () => {
    await app?.close();
  });

  it('takes term 3 as current from its dated week 1 in May, so a term 2 course with no attempt is flagged (#426)', async () => {
    const auth = await student();
    const plan = await newPlan(auth, [{ term: { year: 2025, number: 2 }, placements: [course(code(3))] }]);
    const issuesOn = async (day: string) => {
      now = new Date(`${day}${NOON_IN_VIETNAM}`);
      return brief((await http().get(`/api/plans/${plan.id}/issues`).set(auth).expect(200)).body.issues);
    };
    try {
      expect(await issuesOn('2026-05-17')).not.toContain(`past_term_no_attempt ${code(3)} 2025-2`);
      expect(await issuesOn('2026-05-18')).toContain(`past_term_no_attempt ${code(3)} 2025-2`);
      expect(await issuesOn('2026-05-31')).toContain(`past_term_no_attempt ${code(3)} 2025-2`);
    } finally {
      now = CLOCK_BEFORE_THE_2030_BOARDS;
    }
  });

  it("reports the owner's plan per term and placement, unrecorded data as unknown, and the coverage", async () => {
    const auth = await student();
    const row = { courseCode: code(5), courseName: 'Synthetic', credits: 4, result: 'graded', grade: 7, term: { year: 2029, number: 1 } };
    await http().put('/api/users/me/transcript').set(auth).send({ rows: [row] }).expect(200);
    const plan = await newPlan(auth, [
      { term: { year: 2030, number: 1 }, placements: [course(code(2)), course(code(1)), course(code(3))] },
      { term: { year: 2030, number: 2 }, placements: [course(code(5)), course(code(4)), course(code(6))] },
    ]);

    const { body } = await http().get(`/api/plans/${plan.id}/issues`).set(auth).expect(200);
    expect(body.planId).toBe(plan.id);
    expect(body.trainingType).toBe('advanced');
    expect(body.terms).toEqual([
      { term: { year: 2030, number: 1 }, kind: 'main', credits: 12, caps: { min: 10, max: 22 } },
      { term: { year: 2030, number: 2 }, kind: 'main', credits: 12, caps: { min: 10, max: 22 } },
    ]);
    expect(brief(body.issues)).toEqual([
      `prerequisite_not_met ${code(2)} 2030-1`,
      `not_offered ${code(2)} 2030-1`,
      `prerequisites_not_recorded ${code(3)} 2030-1`,
      `already_passed ${code(5)} 2030-2`,
      `prerequisites_not_recorded ${code(5)} 2030-2`,
      `offering_terms_not_recorded ${code(5)} 2030-2`,
      `prerequisites_not_recorded ${code(4)} 2030-2`,
      `offering_terms_not_recorded ${code(4)} 2030-2`,
      `not_in_curriculum ${code(6)} 2030-2`,
      `prerequisites_not_recorded ${code(6)} 2030-2`,
      `offering_terms_not_recorded ${code(6)} 2030-2`,
    ]);
    expect(body.issues[0]).toMatchObject({ kind: 'violation', position: 0, missingCourseCodes: [code(1)], citation: 'QĐ 1175/QĐ-KHTN Điều 3.1.c' });
    expect(body.issues[1]).toMatchObject({ kind: 'violation', offeredTermNumbers: [2], citation: 'QĐ 1175/QĐ-KHTN Điều 6.5, 7.1.a' });
    expect(body.issues[2]).toMatchObject({ kind: 'unknown', position: 2 });
    expect(body.issues[3]).toMatchObject({ kind: 'flag', citation: 'QĐ 1175/QĐ-KHTN Điều 14.2' });
    expect(body.coverage).toMatchObject({ totalRequired: 16, totalCredits: 8 + 12, totalRemaining: 0, graduation: 'done' });
    expect(body.coverage.groups.map((g: { name: string; credits: number; met: boolean }) => [g.name, g.credits, g.met])).toEqual([
      ['Core', 8, true],
      ['Electives', 12, true],
    ]);
  });

  it('flags a term outside the Tiên tiến caps without refusing the plan, and reports what is left to cover', async () => {
    const auth = await student();
    const plan = await newPlan(auth, [
      { term: { year: 2031, number: 1 }, placements: [course(code(1))] },
      { term: { year: 2031, number: 2 }, placements: [course(code(2)), course(code(3)), course(code(4)), course(code(5)), course(code(6)), slot(electives, 4)] },
    ]);
    const { body } = await http().get(`/api/plans/${plan.id}/issues`).set(auth).expect(200);
    expect(body.issues.filter((i: { code: string }) => i.code.startsWith('load_'))).toEqual([
      expect.objectContaining({ code: 'load_below_minimum', kind: 'flag', term: { year: 2031, number: 1 }, position: null, credits: 4, limit: 10, citation: 'QĐ 1175/QĐ-KHTN Điều 7.2' }),
      expect.objectContaining({ code: 'load_above_maximum', kind: 'flag', term: { year: 2031, number: 2 }, position: null, credits: 24, limit: 22, citation: 'QĐ 1175/QĐ-KHTN Điều 7.2' }),
    ]);
    expect(body.issues[0].message).toContain('needs written approval from the school');
    expect(body.issues[1].message).toContain('Allowed by a petition');
    expect(body.issues.some((i: { code: string }) => i.code === 'requirement_not_covered')).toBe(false);

    await http().put(`/api/plans/${plan.id}/placements`).set(auth).send({ terms: [{ term: { year: 2031, number: 1 }, placements: [course(code(1))] }] }).expect(200);
    const short = (await http().get(`/api/plans/${plan.id}/issues`).set(auth).expect(200)).body;
    expect(short.issues.filter((i: { code: string }) => i.code === 'requirement_not_covered')).toEqual([
      expect.objectContaining({ kind: 'violation', term: null, missingCourseCodes: [code(2)], credits: 4, limit: 8, citation: 'QĐ 1175/QĐ-KHTN Điều 17.3.b' }),
      expect.objectContaining({ requirementGroupId: electives, credits: 0, limit: 8 }),
      expect.objectContaining({ requirementGroupId: null, combinedMinimumId: null, credits: 4, limit: 16 }),
    ]);
    expect(short.coverage).toMatchObject({ totalCredits: 4, totalRemaining: 12, graduation: 'not_yet' });
  });

  it("answers 404 for another student's plan, as for a missing or malformed id, and 401 when signed out", async () => {
    const owner = await student();
    const plan = await newPlan(owner, [{ term: { year: 2030, number: 1 }, placements: [course(code(1))] }]);
    const stranger = await student();
    for (const id of [plan.id, randomUUID(), 'not-a-uuid']) {
      const response = await http().get(`/api/plans/${id}/issues`).set(stranger);
      expect([response.status, response.body.message, response.body.issues]).toEqual([404, 'No plan with this id', undefined]);
    }
    await http().get(`/api/plans/${plan.id}/issues`).expect(401);
    await http().get(`/api/plans/${plan.id}/issues`).set(owner).expect(200);
  });

  it('checks one drop on several terms in one request (the drag preview), in the order sent', async () => {
    const auth = await student();
    const plan = await newPlan(auth, [{ term: { year: 2032, number: 1 }, placements: [course(code(2))] }]);
    const targets = [{ year: 2032, number: 2 }, { year: 2032, number: 1 }];
    const { body } = await http().post(`/api/plans/${plan.id}/issues/drops`).set(auth).send({ terms: plan.terms, placement: course(code(1)), targets }).expect(200);
    expect(body.reports.map((r: { term: unknown }) => r.term)).toEqual(targets);
    const notOffered = (r: { issues: { issues: { code: string; courseCode: string | null }[] } }) => r.issues.issues.some((i) => i.code === 'not_offered' && i.courseCode === code(1));
    expect(body.reports.map(notOffered)).toEqual([true, false]);
    expect(body.reports[1].issues.terms).toEqual([{ term: { year: 2032, number: 1 }, kind: 'main', credits: 8, caps: { min: 10, max: 22 } }]);
    expect((await http().get(`/api/plans/${plan.id}`).set(auth).expect(200)).body.terms).toEqual(plan.terms);
    const send = (body: object, as = auth) => http().post(`/api/plans/${plan.id}/issues/drops`).set(as).send(body);
    await send({ terms: plan.terms, placement: course(code(2)), targets }).expect(400);
    await send({ terms: plan.terms, placement: course(code(1)), targets: [targets[0], targets[0]] }).expect(400);
    await send({ terms: plan.terms, placement: course(code(1)), targets: [] }).expect(400);
    await send({ terms: plan.terms, placement: course('ZZNOSUCH1'), targets }).expect(400);
    await send({ terms: plan.terms, placement: course(code(1)), targets }, await student()).expect(404);
  });

  it('answers a save with the check of the board it saved, so an edit needs no second request (#248)', async () => {
    const auth = await student();
    const plan = await newPlan(auth, [{ term: { year: 2032, number: 1 }, placements: [course(code(1))] }]);
    const board = [{ term: { year: 2032, number: 2 }, placements: [course(code(1))] }];
    const { body } = await http().put(`/api/plans/${plan.id}/placements`).set(auth).send({ terms: board }).expect(200);
    expect(body.terms).toEqual(board);
    expect(body.check.issues.find((i: { code: string }) => i.code === 'not_offered')).toMatchObject({ courseCode: code(1), term: { year: 2032, number: 2 } });
    expect(body.check).toEqual((await http().get(`/api/plans/${plan.id}/issues`).set(auth).expect(200)).body);
  });

  it('reports a course before its earliest term and a course not in the term right after the one it follows (#449, ADR 0022)', async () => {
    const [{ id: curriculumId }] = await db.query(`SELECT id FROM curriculums WHERE code = $1`, [`${program}2030`]);
    await db.query(
      `INSERT INTO course_registration_rules (curriculum_id, course_code, earliest_year_of_study, earliest_term_number, directly_after_course_code)
       VALUES ($1, $2, 2, 1, NULL), ($1, $3, NULL, NULL, $2)`,
      [curriculumId, code(3), code(4)],
    );
    try {
      const auth = await student();
      const plan = await newPlan(auth, [
        { term: { year: 2030, number: 1 }, placements: [course(code(3))] },
        { term: { year: 2030, number: 3 }, placements: [course(code(4))] },
      ]);
      const { body } = await http().get(`/api/plans/${plan.id}/issues`).set(auth).expect(200);
      const registration = body.issues.filter((i: { code: string }) => ['before_earliest_term', 'not_directly_after'].includes(i.code));
      expect(registration).toEqual([
        expect.objectContaining({ code: 'before_earliest_term', kind: 'violation', courseCode: code(3), term: { year: 2030, number: 1 }, requiredTerm: { year: 2031, number: 1 }, afterCourseCode: null }),
        expect.objectContaining({ code: 'not_directly_after', kind: 'violation', courseCode: code(4), term: { year: 2030, number: 3 }, requiredTerm: { year: 2030, number: 2 }, afterCourseCode: code(3) }),
      ]);
    } finally {
      await db.query(`DELETE FROM course_registration_rules WHERE curriculum_id = $1`, [curriculumId]);
    }
  });

  it("gives a drop's preview the same report the save of that board answers with, so the planner can draw a drop at once (#248)", async () => {
    const auth = await student();
    const stays = { term: { year: 2032, number: 1 }, placements: [course(code(2))] };
    const plan = await newPlan(auth, [{ term: stays.term, placements: [course(code(2)), course(code(1))] }]);
    const earlier = { year: 2031, number: 3 };
    const later = { year: 2032, number: 2 };
    const { body } = await http().post(`/api/plans/${plan.id}/issues/drops`).set(auth).send({ terms: [stays], placement: course(code(1)), targets: [earlier, later] }).expect(200);
    const boards = [
      [{ term: earlier, placements: [course(code(1))] }, stays],
      [stays, { term: later, placements: [course(code(1))] }],
    ];
    for (const [i, terms] of boards.entries()) {
      const saved = await http().put(`/api/plans/${plan.id}/placements`).set(auth).send({ terms }).expect(200);
      expect(body.reports[i].issues).toEqual(saved.body.check);
    }
    expect(brief(body.reports[1].issues.issues)).toContain(`prerequisite_not_met ${code(2)} 2032-1`);
  });

  it('reports a course registered with fewer accumulated credits finished than the minimum, from the term the minimum applies (#449, ADR 0022)', async () => {
    const [{ id: curriculumId }] = await db.query(`SELECT id FROM curriculums WHERE code = $1`, [`${program}2030`]);
    await db.query(
      `INSERT INTO course_registration_rules (curriculum_id, course_code, accumulated_credits_min, credits_min_from_year, credits_min_from_term_number)
       VALUES ($1, $2, 8, 2030, 2)`,
      [curriculumId, code(3)],
    );
    try {
      const auth = await student();
      const board = (n: 1 | 2 | 3) => [
        { term: { year: 2030, number: 1 }, placements: [course(code(1))] },
        { term: { year: 2030, number: n }, placements: [course(code(3))] },
      ];
      const plan = await newPlan(auth, board(3));
      const { body } = await http().get(`/api/plans/${plan.id}/issues`).set(auth).expect(200);
      expect(body.issues.filter((i: { code: string }) => i.code === 'registration_credits_below_minimum')).toEqual([
        expect.objectContaining({ kind: 'violation', courseCode: code(3), term: { year: 2030, number: 3 }, credits: 4, limit: 8, citation: 'Thông báo CTĐA 19/11/2026' }),
      ]);
      const beforeTheMinimum = (await http().post(`/api/plans/${plan.id}/issues`).set(auth).send({ terms: board(2) }).expect(200)).body;
      expect(beforeTheMinimum.issues.map((i: { code: string }) => i.code)).not.toContain('registration_credits_below_minimum');
    } finally {
      await db.query(`DELETE FROM course_registration_rules WHERE curriculum_id = $1`, [curriculumId]);
    }
  });

  it('checks a board that is not saved (POST), without changing the saved plan', async () => {
    const auth = await student();
    const plan = await newPlan(auth, [{ term: { year: 2032, number: 1 }, placements: [course(code(1))] }]);
    const board = { terms: [{ term: { year: 2032, number: 2 }, placements: [course(code(1))] }] };
    const { body } = await http().post(`/api/plans/${plan.id}/issues`).set(auth).send(board).expect(200);
    expect(body.planId).toBe(plan.id);
    expect(body.terms).toEqual([{ term: { year: 2032, number: 2 }, kind: 'main', credits: 4, caps: { min: 10, max: 22 } }]);
    expect(body.issues.find((i: { code: string }) => i.code === 'not_offered')).toMatchObject({ courseCode: code(1), term: { year: 2032, number: 2 }, position: 0, offeredTermNumbers: [1] });

    const saved = (await http().get(`/api/plans/${plan.id}`).set(auth).expect(200)).body;
    expect(saved.terms.map((t: { term: { year: number; number: number } }) => `${t.term.year}-${t.term.number}`)).toEqual(['2032-1']);
    const own = (await http().get(`/api/plans/${plan.id}/issues`).set(auth).expect(200)).body;
    expect(own.issues.some((i: { code: string }) => i.code === 'not_offered')).toBe(false);

    await http().post(`/api/plans/${plan.id}/issues`).set(auth).send({ terms: [{ term: { year: 2032, number: 1 }, placements: [course('ZZNOSUCH1')] }] }).expect(400);
    await http().post(`/api/plans/${plan.id}/issues`).set(await student()).send(board).expect(404);
    await http().post(`/api/plans/${plan.id}/issues`).send(board).expect(401);
  });
});
