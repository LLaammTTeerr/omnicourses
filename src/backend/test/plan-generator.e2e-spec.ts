import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Clock } from '../src/config/clock.js';
import { apcs2024 } from '../src/curriculum/seeds/apcs-2024.js';
import { apcs2025 } from '../src/curriculum/seeds/apcs-2025.js';
import { CATALOG_DECISIONS, CURRICULUM_SEEDS } from '../src/curriculum/seeds/index.js';
import type { CurriculumSeed } from '../src/curriculum/seeds/seed-types.js';
import { seedCurricula } from '../src/curriculum/seed-curricula.js';
import { bootApp } from './support/app.js';
import { signedInUser } from './support/users.js';

const TODAY = new Date('2026-12-07T05:00:00Z');
let now = TODAY;
const goal = { targetGraduationTerm: { year: 2028, number: 3 }, creditsPerTerm: 18, internshipTerm: null, coursesToTake: ['CS414'], coursesToAvoid: ['CS404'] };
const GROUP_C = 'Khoa học máy tính (C) - Kiến thức tự chọn';
const OTHER_ELECTIVES_COUNTED_IN_B_AND_C = ['Khoa học máy tính (A) - Kiến thức tự chọn', 'Toán học (B) - Kiến thức tự chọn'];
const GRADUATION_COURSES = ['CS468', 'CS469', 'CS470'];
const codesOf = (seed: CurriculumSeed, groupName: string) => seed.groups.find((g) => g.name === groupName)!.rows.map((r) => r.code);
const onboarded = (cohort: number) => ({ program: 'APCS', cohort, targetGraduationTerm: null, creditsPerTerm: null, internshipTerm: null, finished: true });

type Result = 'graded' | 'in_progress' | 'pass';
const row = (courseCode: string, result: Result, grade: number | null, year: number, number: 1 | 2 | 3) => ({ courseCode, courseName: `Synthetic ${courseCode}`, credits: 4, result, grade, term: { year, number } });

const TRANSCRIPT_2024 = [
  row('CS160', 'graded', 8, 2024, 1),
  row('CM102', 'graded', 7, 2024, 1),
  row('MTH251', 'graded', 3, 2024, 1),
  row('MTH251', 'graded', 6.5, 2024, 2),
  row('CS163', 'graded', 4, 2024, 2),
  row('CS251', 'graded', 9, 2024, 2),
  row('CS350', 'graded', 6, 2025, 1),
  row('MTH253', 'graded', 7, 2025, 1),
  row('CS202', 'in_progress', null, 2026, 1),
  row('PH211', 'in_progress', null, 2026, 1),
];

describe('POST /api/plans/generate (e2e)', () => {
  let app: INestApplication;
  const http = () => request(app.getHttpServer());

  async function student(onboarding: object | null, rows: object[] = []) {
    const { token } = await signedInUser(app);
    const auth = { Authorization: `Bearer ${token}` };
    if (onboarding) await http().put('/api/users/me/onboarding').set(auth).send(onboarding).expect(200);
    if (rows.length) await http().put('/api/users/me/transcript').set(auth).send({ rows }).expect(200);
    return auth;
  }

  beforeAll(async () => {
    app = await bootApp((builder) => builder.overrideProvider(Clock).useValue({ now: () => now }));
    await seedCurricula(app.get(DataSource), CURRICULUM_SEEDS, CATALOG_DECISIONS);
  });

  afterAll(async () => {
    await app?.close();
  });

  it('needs a signed-in student', async () => {
    await http().post('/api/plans/generate').send(goal).expect(401);
  });

  it.each([
    ['a course both to take and to avoid', { ...goal, coursesToAvoid: ['CS414'] }, { field: 'coursesToAvoid', rule: 'notInCoursesToTake' }],
    ['a target before the current term', { ...goal, targetGraduationTerm: { year: 2025, number: 3 } }, { field: 'targetGraduationTerm', rule: 'inGoalTermWindow' }],
    ['a field the goal does not have', { ...goal, extra: true }, { field: 'extra', rule: 'whitelistValidation' }],
  ])('answers 400 validation_failed for %s', async (_, body, fieldError) => {
    const auth = await student(onboarded(2024));
    const { body: error } = await http().post('/api/plans/generate').set(auth).send(body).expect(400);
    expect(error).toMatchObject({ statusCode: 400, code: 'validation_failed', fieldErrors: [expect.objectContaining(fieldError)] });
  });

  it('answers 400 unknown_course for a code the catalog does not have', async () => {
    const auth = await student(onboarded(2024));
    const { body } = await http().post('/api/plans/generate').set(auth).send({ ...goal, coursesToTake: ['ZZ999'] }).expect(400);
    expect(body).toMatchObject({ statusCode: 400, code: 'unknown_course' });
  });

  it('answers 409 onboarding_required before onboarding is finished', async () => {
    const auth = await student(null);
    const { body } = await http().post('/api/plans/generate').set(auth).send(goal).expect(409);
    expect(body).toMatchObject({ statusCode: 409, code: 'onboarding_required' });
  });

  it.each([
    ['program_not_supported', 'a program the planner does not cover', 'CNTT-TCTA-MMT', 2025],
    ['curriculum_not_found', 'a cohort with no curriculum', 'APCS', 2023],
  ])('answers 409 %s when the onboarding answers name %s', async (code, _, programCode, cohortYear) => {
    const { token, userId } = await signedInUser(app);
    const auth = { Authorization: `Bearer ${token}` };
    await http().put('/api/users/me/onboarding').set(auth).send(onboarded(2024)).expect(200);
    await app.get(DataSource).query('UPDATE onboarding_answers SET program_code = $1, cohort_year = $2 WHERE user_id = $3', [programCode, cohortYear, userId]);
    const { body } = await http().post('/api/plans/generate').set(auth).send(goal).expect(409);
    expect(body).toMatchObject({ statusCode: 409, code });
  });

  it.each([
    [2024, apcs2024],
    [2025, apcs2025],
  ])('overrides the avoid list of APCS %s only after every other course the engine counts, and says so', async (cohort, seed) => {
    const auth = await student(onboarded(cohort));
    const coursesToAvoid = codesOf(seed, GROUP_C);
    const plan = (await http().post('/api/plans/generate').set(auth).send({ ...goal, coursesToTake: [], coursesToAvoid }).expect(200)).body;
    const placements = plan.terms.flatMap((t: { placements: { courseCode: string | null; reason: { code: string } }[] }) => t.placements);
    const avoidedPlaced = placements.filter((p: { courseCode: string | null }) => coursesToAvoid.includes(p.courseCode!));
    const placed = placements.map((p: { courseCode: string | null }) => p.courseCode);
    expect(avoidedPlaced.length).toBeGreaterThan(0);
    expect(avoidedPlaced.every((p: { reason: { code: string } }) => p.reason.code === 'avoided_but_needed')).toBe(true);
    expect(placed).toEqual(expect.arrayContaining(OTHER_ELECTIVES_COUNTED_IN_B_AND_C.flatMap((name) => codesOf(seed, name))));
    expect(plan.estimatedGraduationTerm).not.toBeNull();
  });

  it.each([2024, 2025])('overrides the avoid list once when a course off it needs an avoided prerequisite, for a new APCS %s student', async (cohort) => {
    const auth = await student(onboarded(cohort));
    const plan = (await http().post('/api/plans/generate').set(auth).send({ ...goal, coursesToTake: [], coursesToAvoid: ['CS468', 'CS469'] }).expect(200)).body;
    const graduation = plan.terms
      .flatMap((t: { placements: { courseCode: string | null; reason: { code: string } }[] }) => t.placements)
      .filter((p: { courseCode: string | null }) => ['CS468', 'CS469', 'CS470'].includes(p.courseCode!))
      .map((p: { courseCode: string; reason: { code: string } }) => `${p.courseCode}:${p.reason.code}`);
    expect(graduation).toEqual(['CS468:avoided_but_needed']);
  });

  it.each([
    [2024, { year: 2027, number: 2 }],
    [2025, { year: 2028, number: 2 }],
  ])('places the capstone of a new APCS %s student no earlier than year 4 term 2, CS470 in the term right after CS469 (#449)', async (cohort, earliest) => {
    const auth = await student(onboarded(cohort));
    const plan = (await http().post('/api/plans/generate').set(auth).send({ ...goal, targetGraduationTerm: { year: 2029, number: 3 }, coursesToTake: [], coursesToAvoid: ['CS468'] }).expect(200)).body;
    const termOf = (code: string) => plan.terms.find((t: { placements: { courseCode: string | null }[] }) => t.placements.some((p) => p.courseCode === code))?.term;
    const [capstone1, capstone2] = [termOf('CS469'), termOf('CS470')];
    expect(capstone1.year * 3 + capstone1.number).toBeGreaterThanOrEqual(earliest.year * 3 + earliest.number);
    expect(capstone2).toEqual(capstone1.number === 3 ? { year: capstone1.year + 1, number: 1 } : { year: capstone1.year, number: capstone1.number + 1 });
    expect(termOf('CS468')).toBeUndefined();
    expect(plan.check.issues.filter((issue: { kind: string }) => issue.kind === 'violation')).toEqual([]);
  });

  it('places CS404 in the internship term of an APCS 2024 goal, year 3 term 3, and leaves it out a term earlier (#449)', async () => {
    const auth = await student(onboarded(2024));
    const ask = (internshipTerm: object) => http().post('/api/plans/generate').set(auth).send({ ...goal, coursesToTake: [], coursesToAvoid: [], internshipTerm }).expect(200);
    const plan = (await ask({ year: 2026, number: 3 })).body;
    const placed = plan.terms.flatMap((t: { term: object; placements: { courseCode: string | null; reason: object }[] }) => t.placements.map((p) => ({ term: t.term, ...p })));
    expect(placed.find((p: { courseCode: string | null }) => p.courseCode === 'CS404')).toMatchObject({
      term: { year: 2026, number: 3 },
      reason: { code: 'internship', courseCode: 'CS404', term: { year: 2026, number: 3 } },
    });
    expect(plan.check.issues.filter((issue: { kind: string }) => issue.kind === 'violation')).toEqual([]);
    const early = (await ask({ year: 2026, number: 2 })).body;
    expect(early.leftOut).toContainEqual(expect.objectContaining({ courseCode: 'CS404', reason: expect.objectContaining({ code: 'internship_before_earliest_term', term: { year: 2026, number: 3 } }) }));
  });

  it.each([
    [2024, apcs2024, { year: 2027, number: 1 }, { year: 2027, number: 2 }],
    [2025, apcs2025, { year: 2028, number: 1 }, { year: 2028, number: 2 }],
  ])('names the earliest term of the thesis, not the credit cap, to an APCS %s student with only the thesis left (UC-07 A5)', async (cohort, seed, target, thesisFrom) => {
    const rows = seed.groups.flatMap((g) => g.rows).filter(({ code }) => !GRADUATION_COURSES.includes(code)).map(({ code, credits }) => ({ ...row(code, 'graded', 8, 2025, 3), credits }));
    const auth = await student(onboarded(cohort), rows);
    const { body } = await http().post('/api/plans/generate').set(auth).send({ ...goal, targetGraduationTerm: target, coursesToTake: [] }).expect(200);
    expect(body.goalNotMet).toEqual([
      expect.objectContaining({
        code: 'target_not_reachable',
        term: target,
        citation: null,
        suggestedCreditsPerTerm: null,
        blockingRules: [expect.objectContaining({ code: 'before_earliest_term', courseCode: 'CS468', requiredTerm: thesisFrom, citation: 'Chương trình đào tạo: Kế hoạch giảng dạy' })],
        internshipTerm: null,
      }),
    ]);
  });

  it('offers a new APCS 2024 student a load that reaches the target, and meets the whole goal when planned with that load (UC-07 A5)', async () => {
    const auth = await student(onboarded(2024));
    const unmetWith = async (creditsPerTerm: number) => {
      const body = { ...goal, targetGraduationTerm: { year: 2030, number: 1 }, creditsPerTerm };
      return (await http().post('/api/plans/generate').set(auth).send(body).expect(200)).body.goalNotMet;
    };
    const { suggestedCreditsPerTerm } = (await unmetWith(14)).find((g: { code: string }) => g.code === 'target_not_reachable');
    expect(suggestedCreditsPerTerm).toBeGreaterThan(14);
    expect(await unmetWith(suggestedCreditsPerTerm)).toEqual([]);
  });

  it('reports a saved APCS 2024 plan whose thesis is registered below 140 credits, counting what the audit counts plus the courses in progress (#449)', async () => {
    const auth = await student(onboarded(2024), TRANSCRIPT_2024);
    const audit = (await http().get('/api/users/me/audit').set(auth).expect(200)).body;
    const terms = [{ term: { year: 2027, number: 2 }, placements: [{ kind: 'course', courseCode: 'CS468', requirementGroupId: null, credits: null }] }];
    const plan = (await http().post('/api/plans').set(auth).send({ name: 'Thesis early', programCode: 'APCS', cohortYear: 2024, terms }).expect(201)).body;
    const { body } = await http().get(`/api/plans/${plan.id}/issues`).set(auth).expect(200);
    expect(body.issues.filter((i: { code: string }) => i.code === 'registration_credits_below_minimum')).toEqual([
      expect.objectContaining({ kind: 'violation', courseCode: 'CS468', term: { year: 2027, number: 2 }, credits: audit.credits.towardTotal + audit.credits.inProgressTowardTotal, limit: 140 }),
    ]);
  });

  describe.each([
    [2024, new Date('2024-09-15T05:00:00Z'), { year: 2027, number: 1 }, { year: 2027, number: 2 }],
    [2025, new Date('2025-09-15T05:00:00Z'), { year: 2028, number: 1 }, { year: 2028, number: 2 }],
  ])('the default plan of a new APCS %s student asked in their first September (#587, #739)', (cohort, asked, emptyTerm, capstoneTerm) => {
    const DEFAULT_GOAL = { targetGraduationTerm: null, creditsPerTerm: null, internshipTerm: null, coursesToTake: [], coursesToAvoid: [] };
    let plan: Record<string, any>;

    beforeAll(async () => {
      const auth = await student(onboarded(cohort));
      now = asked;
      try {
        plan = (await http().post('/api/plans/generate').set(auth).send(DEFAULT_GOAL).expect(200)).body;
      } finally {
        now = TODAY;
      }
    });

    it('lists year 4 term 1 as empty, keeps it off the terms to save, and places the capstone in year 4 term 2', () => {
      const planned = plan.terms.map((t: { term: object }) => t.term);
      expect(plan.emptyTerms).toEqual([emptyTerm]);
      expect(planned).not.toContainEqual(emptyTerm);
      expect(planned.at(-1)).toEqual(capstoneTerm);
    });

    it('has the engine check year 4 term 1 at 0 credits, below the minimum it cites, and keeps every placement free of violations', () => {
      expect(plan.check.terms).toContainEqual(expect.objectContaining({ term: emptyTerm, credits: 0 }));
      expect(plan.check.issues.filter((i: { term: object | null }) => JSON.stringify(i.term) === JSON.stringify(emptyTerm))).toEqual([
        expect.objectContaining({ code: 'load_below_minimum', kind: 'flag', credits: 0, citation: expect.any(String) }),
      ]);
      expect(plan.check.issues.filter((issue: { kind: string }) => issue.kind === 'violation')).toEqual([]);
    });
  });

  describe.each([
    ['APCS 2024, with a transcript and courses in progress', 2024, TRANSCRIPT_2024],
    ['APCS 2025, with no transcript', 2025, []],
  ])('a synthetic %s', (_, cohort, rows) => {
    let auth: Record<string, string>;
    let plan: Record<string, any>;

    beforeAll(async () => {
      auth = await student(onboarded(cohort), rows);
      plan = (await http().post('/api/plans/generate').set(auth).send(goal).expect(200)).body;
    });

    it('gets a plan the rule engine finds no violation in, covering every requirement', () => {
      expect(plan.check.issues.filter((issue: { kind: string }) => issue.kind === 'violation')).toEqual([]);
      expect(plan.estimatedGraduationTerm).not.toBeNull();
      expect(plan).toMatchObject({ programCode: 'APCS', cohortYear: cohort, leftOut: [] });
    });

    it('places the course to take and never the course to avoid, within the credits per term', () => {
      const placed = plan.terms.flatMap((t: { placements: { courseCode: string }[] }) => t.placements.map((p) => p.courseCode));
      expect(placed).toContain('CS414');
      expect(placed).not.toContain('CS404');
      expect(plan.check.terms.filter((t: { term: object }) => !rows.some((r) => JSON.stringify(r.term) === JSON.stringify(t.term))).every((t: { credits: number }) => t.credits <= goal.creditsPerTerm)).toBe(true);
    });

    it('gives the same plan for the same goal', async () => {
      expect((await http().post('/api/plans/generate').set(auth).send(goal).expect(200)).body).toEqual(plan);
    });

    it('saves through POST /plans once the reasons are taken off', async () => {
      const terms = plan.terms.map((t: { term: object; placements: Record<string, unknown>[] }) => ({ term: t.term, placements: t.placements.map(({ reason: _reason, ...placement }) => placement) }));
      await http().post('/api/plans').set(auth).send({ name: 'Generated plan', programCode: plan.programCode, cohortYear: plan.cohortYear, terms }).expect(201);
    });
  });
});
