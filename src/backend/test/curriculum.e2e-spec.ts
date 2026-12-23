import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { apcs2024 } from '../src/curriculum/seeds/apcs-2024.js';
import { CATALOG_DECISIONS, CURRICULUM_SEEDS } from '../src/curriculum/seeds/index.js';
import { seedCurricula } from '../src/curriculum/seed-curricula.js';
import { bootApp } from './support/app.js';
import { signedInUser } from './support/users.js';

interface Group {
  id: string;
  name: string;
  kind: string;
  creditsTotal: number | null;
  creditsTotalMin: number | null;
  officialNotes: string | null;
  courses: { code: string; credits: number }[];
  options: string[][];
}

const FIRST_MATH_COURSE = { code: 'MTH251', credits: 4 };

describe('Curriculum API (e2e)', () => {
  let app: INestApplication;
  let token: string;
  const http = () => request(app.getHttpServer());
  const get = (path: string) => http().get(path).set('Authorization', `Bearer ${token}`);

  beforeAll(async () => {
    app = await bootApp();
    await seedCurricula(app.get(DataSource), CURRICULUM_SEEDS, CATALOG_DECISIONS);
    ({ token } = await signedInUser(app));
  });

  afterAll(async () => {
    await app?.close();
  });

  it('lists every seeded program with its cohorts, and the ones offered to students (#427)', async () => {
    const { body } = await get('/api/programs').expect(200);
    const byCode = Object.fromEntries((body.programs as { code: string; cohortYears: number[]; offeredCohortYears: number[] }[]).map((p) => [p.code, p]));
    expect(byCode.APCS).toEqual({
      code: 'APCS',
      nameVi: apcs2024.program.name_vi,
      nameEn: apcs2024.program.name_en,
      faculty: null,
      trainingType: 'advanced',
      cohortYears: [2024, 2025, 2026],
      offeredCohortYears: [2024, 2025],
    });
    for (const seed of CURRICULUM_SEEDS) {
      const { cohortYears, offeredCohortYears } = byCode[seed.program.code]!;
      expect(cohortYears).toContain(seed.curriculum.cohort_year);
      expect([seed.program.code, offeredCohortYears.includes(seed.curriculum.cohort_year)]).toEqual([seed.program.code, seed.offered]);
    }
  });

  it('returns the APCS 2024 curriculum with every group and course of the seed', async () => {
    const { body } = await get('/api/programs/APCS/curricula/2024').expect(200);
    expect(body).toMatchObject({
      code: 'APCS2024',
      program: { code: 'APCS' },
      cohortYear: 2024,
      nameVi: apcs2024.curriculum.name_vi,
      nameEn: apcs2024.curriculum.name_en,
      language: 'en',
      totalCreditsMin: 163,
    });
    const groups = body.requirementGroups as Group[];
    const expected = apcs2024.groups
      .map((g) => ({
        name: g.name,
        nameEn: g.name_en ?? null,
        kind: g.kind,
        creditsTotal: g.credits_total,
        creditsTotalMin: g.credits_total_min,
        officialNotes: g.official_notes,
        officialNotesEn: g.official_notes_en ?? null,
        courses: g.rows.map((r) => r.code).sort(),
        options: g.options_are_rules ? (g.options ?? []).map((o) => [...o.codes].sort()) : [],
      }))
      .sort((a, b) => (a.name < b.name ? -1 : 1));
    expect(groups.every((g) => /^[0-9a-f-]{36}$/.test(g.id))).toBe(true);
    expect(groups.map(({ id: _, ...g }) => ({ ...g, courses: g.courses.map((c) => c.code) }))).toEqual(expected);

    const credits = Object.fromEntries(groups.flatMap((g) => g.courses.map((c) => [c.code, c.credits])));
    const printed = apcs2024.groups.flatMap((g) => g.rows);
    expect(Object.keys(credits).length).toBe(new Set(printed.map((r) => r.code)).size);
    const decided = new Set(CATALOG_DECISIONS.filter((d) => d.field === 'credits').map((d) => d.code));
    for (const row of printed) if (!decided.has(row.code)) expect(credits[row.code]).toBe(row.credits);
  });

  it('reads prerequisites and offering terms as not recorded (null), never as none, while F12 has stored none', async () => {
    const seed = CURRICULUM_SEEDS.find((s) => s.program.code !== 'APCS')!;
    const { body } = await get(`/api/programs/${seed.program.code}/curricula/${seed.curriculum.cohort_year}`).expect(200);
    const courses = (body.requirementGroups as Group[]).flatMap((g) => g.courses as unknown as { prerequisites: unknown; offeringTerms: unknown }[]);
    expect(courses.length).toBeGreaterThan(0);
    for (const course of courses) expect([course.prerequisites, course.offeringTerms]).toEqual([null, null]);
  });

  it.each([2024, 2025])('reads every seeded APCS %i course as having no prerequisite ([]) except CS470 (CS469), offering terms still not recorded', async (cohort) => {
    const seed = CURRICULUM_SEEDS.find((s) => s.program.code === 'APCS' && s.curriculum.cohort_year === cohort)!;
    expect(seed.no_prerequisites).toMatchObject({ date: '2026-11-15' });
    const { body } = await get(`/api/programs/APCS/curricula/${cohort}`).expect(200);
    const read = new Map(
      (body.requirementGroups as Group[]).flatMap((g) => g.courses as unknown as { code: string; prerequisites: unknown; offeringTerms: unknown }[]).map((c) => [c.code, c]),
    );
    const codes = [...new Set(seed.groups.flatMap((g) => g.rows.map((r) => r.code)))];
    expect(codes.length).toBeGreaterThan(0);
    expect(codes).toContain('CS470');
    for (const code of codes) {
      expect([code, read.get(code)?.prerequisites, read.get(code)?.offeringTerms]).toEqual([code, code === 'CS470' ? ['CS469'] : [], null]);
    }
  });

  it('checks CS470 against CS469 in an APCS plan: not met in the same term, met when CS469 comes a term earlier', async () => {
    const auth = { Authorization: `Bearer ${token}` };
    const course = (courseCode: string) => ({ kind: 'course', courseCode, requirementGroupId: null, credits: null });
    const prerequisiteIssues = async (terms: unknown) => {
      const plan = (await http().post('/api/plans').set(auth).send({ name: 'Capstone plan', programCode: 'APCS', cohortYear: 2025, terms }).expect(201)).body;
      const { body } = await http().get(`/api/plans/${plan.id}/issues`).set(auth).expect(200);
      return (body.issues as { code: string; courseCode: string | null; missingCourseCodes?: string[] }[])
        .filter((i) => i.code.startsWith('prerequisite'))
        .map((i) => [i.code, i.courseCode, i.missingCourseCodes]);
    };
    expect(await prerequisiteIssues([{ term: { year: 2031, number: 1 }, placements: [course('CS469'), course('CS470')] }])).toEqual([
      ['prerequisite_not_met', 'CS470', ['CS469']],
    ]);
    expect(
      await prerequisiteIssues([
        { term: { year: 2031, number: 1 }, placements: [course('CS469')] },
        { term: { year: 2031, number: 2 }, placements: [course('CS470')] },
      ]),
    ).toEqual([]);
  });

  it('checks an APCS plan: no prerequisite is unknown any more, in the issues and in the drag preview; offering terms still are', async () => {
    const auth = { Authorization: `Bearer ${token}` };
    const course = (courseCode: string) => ({ kind: 'course', courseCode, requirementGroupId: null, credits: null });
    const terms = [{ term: { year: 2030, number: 1 }, placements: [course('CS163'), course('CS201')] }];
    const plan = (await http().post('/api/plans').set(auth).send({ name: 'APCS plan', programCode: 'APCS', cohortYear: 2024, terms }).expect(201)).body;
    const brief = (issues: { code: string; kind: string; courseCode: string | null }[]) => issues.filter((i) => i.kind === 'unknown').map((i) => `${i.code} ${i.courseCode}`);

    const { body } = await http().get(`/api/plans/${plan.id}/issues`).set(auth).expect(200);
    expect(brief(body.issues)).toEqual(['offering_terms_not_recorded CS163', 'offering_terms_not_recorded CS201']);
    expect(body.issues.some((i: { code: string }) => i.code === 'prerequisite_not_met')).toBe(false);

    const target = { year: 2030, number: 1 };
    const drop = await http().post(`/api/plans/${plan.id}/issues/drops`).set(auth).send({ terms: plan.terms, placement: course('CS160'), targets: [target] }).expect(200);
    expect(brief(drop.body.reports[0].issues.issues)).toEqual([
      'offering_terms_not_recorded CS163',
      'offering_terms_not_recorded CS201',
      'offering_terms_not_recorded CS160',
    ]);
    const groupA = drop.body.reports[0].issues.coverage.groups.find((g: { name: string }) => g.name === 'Khoa học máy tính (A) - Kiến thức bắt buộc');
    expect([groupA.credits, groupA.requiredCredits]).toEqual([12, 40]);
  });

  it('answers 404 for an unknown program, an unknown cohort or a malformed cohort', async () => {
    const unknown = await get('/api/programs/ZZ-NOT-A-PROGRAM/curricula/2024').expect(404);
    expect(unknown.body).toEqual({ statusCode: 404, code: 'not_found', message: 'No curriculum for this program and cohort' });
    await get('/api/programs/APCS/curricula/1999').expect(404);
    await get('/api/programs/APCS/curricula/twenty').expect(404);
  });

  it('returns a course with the groups that link to it, across cohorts', async () => {
    const code = apcs2024.groups.find((g) => g.name === 'Toán học - Kiến thức bắt buộc')!.rows[0]!.code;
    expect(code).toBe(FIRST_MATH_COURSE.code);
    const { body } = await get(`/api/courses/${code}`).expect(200);
    expect(body).toMatchObject(FIRST_MATH_COURSE);
    const apcs = (body.memberships as { programCode: string; cohortYear: number; requirementGroupName: string }[]).filter((m) => m.programCode === 'APCS');
    expect(apcs).toContainEqual(expect.objectContaining({ cohortYear: 2024, curriculumCode: 'APCS2024', requirementGroupName: 'Toán học - Kiến thức bắt buộc', kind: 'compulsory' }));
  });

  it('answers 404 for an unknown or malformed course code', async () => {
    const unknown = await get('/api/courses/ZZ99999').expect(404);
    expect(unknown.body).toEqual({ statusCode: 404, code: 'not_found', message: 'No course has this code' });
    await get('/api/courses/csc10001').expect(404);
  });

  it('computes per-course standing against the student transcript via GET /api/programs/:program/curricula/:cohort/standing', async () => {
    const { token: studentToken } = await signedInUser(app);
    const auth = { Authorization: `Bearer ${studentToken}` };
    await http()
      .put('/api/users/me/transcript')
      .set(auth)
      .send({
        rows: [{ courseCode: 'CS469', courseName: 'Đề cương khóa luận', credits: 2, result: 'fail', grade: null, term: { year: 2025, number: 1 } }],
      })
      .expect(200);

    const locked = await http().get('/api/programs/APCS/curricula/2024/standing').set(auth).expect(200);
    const byCode = new Map((locked.body.courses as { code: string; transcriptStatus: string | null; readiness: string | null; missingPrerequisites: string[] }[]).map((c) => [c.code, c]));
    expect(byCode.get('CS469')).toEqual({ code: 'CS469', transcriptStatus: 'failed', readiness: 'available', missingPrerequisites: [] });
    expect(byCode.get('CS470')).toEqual({ code: 'CS470', transcriptStatus: null, readiness: 'locked', missingPrerequisites: ['CS469'] });

    const missing = await http().get('/api/programs/APCS/curricula/1999/standing').set(auth).expect(404);
    expect(missing.body).toEqual({ statusCode: 404, code: 'not_found', message: 'No curriculum for this program and cohort' });
    await http().get('/api/programs/APCS/curricula/twenty/standing').set(auth).expect(404);
  });

  it('refuses every route without a token', async () => {
    for (const path of ['/api/programs', '/api/programs/APCS/curricula/2024', '/api/programs/APCS/curricula/2024/standing', '/api/courses/ZZ99999']) {
      await http().get(path).expect(401);
    }
  });
});
