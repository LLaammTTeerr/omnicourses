import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AccessAdminService, bootstrapAccessManager } from '../src/curriculum-admin/access-admin.service.js';
import { COURSE_REFERENCE_COUNTS } from '../src/curriculum-admin/catalog-admin.service.js';
import { MAX_OPTION_COURSES } from '../src/curriculum-admin/curriculum-admin.dto.js';
import { SINGLE_KEY_LOCKS } from '../src/common/advisory-locks.js';
import { AdminWriteService } from '../src/admin-access/admin-write.service.js';
import { GLOBAL_PERMISSIONS } from '../src/admin-access/admin-grant.entities.js';
import { CATALOG_DECISIONS, CURRICULUM_SEEDS } from '../src/curriculum/seeds/index.js';
import { seedCurricula } from '../src/curriculum/seed-curricula.js';
import { authed, grantGlobal, runSuffix } from './support/admin.js';
import { bootApp } from './support/app.js';
import { backendPid, STILL_WAITING, waitUntilConnectionsQueuedBehind, within } from './support/locks.js';
import { privateSchema } from './support/schema.js';
import { signedInUser } from './support/users.js';

interface ReadCourse {
  code: string;
  credits: number;
  prerequisites: string[] | null;
  offeringTerms: number[] | null;
  registrationRule: object | null;
}
interface ReadGroup {
  id: string;
  name: string;
  options: string[][];
  courses: ReadCourse[];
}

const READ_LIMIT_MS = 1_000;

describe('Curriculum administration API (e2e)', () => {
  let app: INestApplication;
  let db: DataSource;
  const http = () => request(app.getHttpServer());
  const as = authed(() => app);

  const suffix = runSuffix();
  const testCode = (letter: string) => `ZZ${suffix}${letter}`;
  const [A, B, C, D, E, F] = [testCode('A'), testCode('B'), testCode('C'), testCode('D'), testCode('E'), testCode('F')] as const;
  const groupName = `zz-e2e ${suffix}`;

  let admin: { token: string; userId: string };
  let stranger: { token: string; userId: string };
  let manager: { token: string; userId: string };
  let maintainer: { token: string; userId: string };
  let apcs: string;
  let clc: string;
  let apcs2024: string;
  let apcs2025: string;
  let apcs2026: string;
  let clcCurriculum: string;
  let clcCode: string;
  let group2024: string;
  let group2025: string;
  const cohort = (program: string, curriculum: string) => `/api/admin/programs/${program}/cohorts/${curriculum}`;
  const groupPath = () => `${cohort(apcs, apcs2024)}/requirement-groups/${group2024}`;
  const prereqs = (code: string) => `${cohort(apcs, apcs2024)}/courses/${code}/prerequisites`;
  const offerings = (code: string) => `${cohort(apcs, apcs2024)}/courses/${code}/offering-terms`;
  const registration = (code: string) => `${cohort(apcs, apcs2024)}/courses/${code}/registration-rule`;
  const options = () => `${groupPath()}/options`;
  const THESIS_RULE = { earliest: { yearOfStudy: 4, number: 2 }, creditMinimum: { credits: 140, from: { year: 2026, number: 1 } }, isInternship: false, directlyAfter: null };
  const readGroup = async (program: string, year: number, name: string): Promise<ReadGroup> => {
    const { body } = await as(admin.token).get(`/api/programs/${program}/curricula/${year}`).expect(200);
    return (body.requirementGroups as ReadGroup[]).find((g) => g.name === name)!;
  };

  beforeAll(async () => {
    app = await bootApp();
    db = app.get(DataSource);
    await seedCurricula(db, CURRICULUM_SEEDS, CATALOG_DECISIONS);
    [admin, stranger, manager, maintainer] = await Promise.all([signedInUser(app), signedInUser(app), signedInUser(app), signedInUser(app)]);

    const id = async (sql: string, params: unknown[]) => ((await db.query(sql, params)) as { id: string }[])[0]!.id;
    apcs = await id(`SELECT id FROM programs WHERE code = 'APCS'`, []);
    apcs2024 = await id('SELECT id FROM curriculums WHERE program_id = $1 AND cohort_year = 2024', [apcs]);
    apcs2025 = await id('SELECT id FROM curriculums WHERE program_id = $1 AND cohort_year = 2025', [apcs]);
    apcs2026 = await id('SELECT id FROM curriculums WHERE program_id = $1 AND cohort_year = 2026', [apcs]);
    [{ id: clc, code: clcCode }] = await db.query(`SELECT id, code FROM programs WHERE code LIKE 'CNTT-TCTA-%' ORDER BY code LIMIT 1`);
    clcCurriculum = await id('SELECT id FROM curriculums WHERE program_id = $1', [clc]);

    await grantGlobal(db, manager.userId, 'access_manager');
    await as(manager.token).put(`/api/admin/access/users/${admin.userId}/programs/${apcs}`).expect(200);
    await as(manager.token).put(`/api/admin/access/users/${maintainer.userId}/global/catalog_maintainer`).expect(200);

    for (const code of [A, B, C, D, E]) await as(maintainer.token).post('/api/admin/catalog/courses', { code: code.toLowerCase(), nameVi: `Học phần ${code}`, credits: 4 }).expect(201);
    group2024 = (await as(admin.token).post(`${cohort(apcs, apcs2024)}/requirement-groups`, { name: groupName, kind: 'elective' }).expect(201)).body.id;
    group2025 = (await as(admin.token).post(`${cohort(apcs, apcs2025)}/requirement-groups`, { name: groupName, kind: 'elective' }).expect(201)).body.id;
    for (const code of [A, B, C, D]) await as(admin.token).put(`${groupPath()}/courses/${code}`).expect(204);
  });

  afterAll(async () => {
    await app?.close();
  });

  it('refuses the admin routes without a token', async () => {
    await http().get('/api/admin/programs').expect(401);
    await http().put(prereqs(A)).send({ prerequisites: [] }).expect(401);
    await http().put(registration(A)).send(THESIS_RULE).expect(401);
    await http().delete(registration(A)).expect(401);
    await http().put(options()).send({ options: [] }).expect(401);
    await http().post('/api/admin/catalog/courses').send({}).expect(401);
  });

  it('gives a signed-in user without a grant 403 on every kind of write, and no program to edit', async () => {
    const s = as(stranger.token);
    expect((await s.get('/api/admin/programs').expect(200)).body).toEqual({ programs: [] });
    const refused = [
      await s.post(`${cohort(apcs, apcs2024)}/requirement-groups`, { name: `${groupName} x`, kind: 'elective' }),
      await s.put(prereqs(B), { prerequisites: [] }),
      await s.put(offerings(B), { terms: [1] }),
      await s.put(registration(B), THESIS_RULE),
      await s.delete(registration(B)),
      await s.put(options(), { options: [[A]] }),
      await s.put(`${groupPath()}/courses/${E}`),
      await s.delete(groupPath()),
    ];
    for (const response of refused) expect([response.status, response.body.code, response.body.permission]).toEqual([403, 'permission_required', 'program_admin']);
    const catalog = await s.patch(`/api/admin/catalog/courses/${E}`, { credits: 2 });
    expect([catalog.status, catalog.body.permission]).toEqual([403, 'catalog_maintainer']);
    const access = await s.put(`/api/admin/access/users/${stranger.userId}/programs/${apcs}`);
    expect([access.status, access.body.permission]).toEqual([403, 'access_manager']);
  });

  it("tells any signed-in user their own grants, and never another user's", async () => {
    await http().get('/api/admin/grants').expect(401);
    expect((await as(stranger.token).get('/api/admin/grants').expect(200)).body).toEqual({ userId: stranger.userId, programs: [], permissions: [] });
    expect((await as(admin.token).get('/api/admin/grants').expect(200)).body).toEqual({
      userId: admin.userId,
      programs: [{ programId: apcs, programCode: 'APCS', grantedAt: expect.any(String), grantedBy: manager.userId }],
      permissions: [],
    });
    expect((await as(maintainer.token).get('/api/admin/grants').expect(200)).body).toEqual({
      userId: maintainer.userId,
      programs: [],
      permissions: [{ permission: 'catalog_maintainer', grantedAt: expect.any(String), grantedBy: manager.userId }],
    });
    expect((await as(manager.token).get('/api/admin/grants').expect(200)).body).toEqual({
      userId: manager.userId,
      programs: [],
      permissions: [{ permission: 'access_manager', grantedAt: expect.any(String), grantedBy: null }],
    });
    const asked = await as(stranger.token).get(`/api/admin/grants?userId=${admin.userId}`).expect(200);
    expect(asked.body).toEqual({ userId: stranger.userId, programs: [], permissions: [] });
    expect(Object.keys(asked.body).sort()).toEqual(['permissions', 'programs', 'userId']);
  });

  it('lets the APCS administrator list APCS with its cohorts, and not write CLC, even through nested IDs', async () => {
    const { body } = await as(admin.token).get('/api/admin/programs').expect(200);
    expect(body.programs).toEqual([
      {
        id: apcs,
        code: 'APCS',
        nameVi: expect.any(String),
        curricula: [
          { id: apcs2024, code: 'APCS2024', cohortYear: 2024 },
          { id: apcs2025, code: 'APCS2025', cohortYear: 2025 },
          { id: apcs2026, code: 'APCS2026', cohortYear: 2026 },
        ],
      },
    ]);
    const before = await db.query('SELECT count(*)::int AS n FROM requirement_groups WHERE curriculum_id = $1', [clcCurriculum]);
    const direct = await as(admin.token).post(`${cohort(clc, clcCurriculum)}/requirement-groups`, { name: groupName, kind: 'elective' });
    expect([direct.status, direct.body.code]).toEqual([403, 'permission_required']);
    await as(admin.token).post(`${cohort(apcs, clcCurriculum)}/requirement-groups`, { name: groupName, kind: 'elective' }).expect(404);
    await as(admin.token).put(`${cohort(apcs, clcCurriculum)}/courses/${A}/offering-terms`, { terms: [1] }).expect(404);
    expect(await db.query('SELECT count(*)::int AS n FROM requirement_groups WHERE curriculum_id = $1', [clcCurriculum])).toEqual(before);
    expect((await as(admin.token).post('/api/admin/catalog/courses', { code: `${A}X`, nameVi: 'x', credits: 1 })).body.permission).toBe('catalog_maintainer');
  });

  it('rejects malformed codes, unknown fields and a negative credit total with 400 validation_failed', async () => {
    const bad = [
      await as(admin.token).put(prereqs('cs.101'), { prerequisites: [] }),
      await as(admin.token).put(prereqs(B), { prerequisites: ['not a code'] }),
      await as(admin.token).put(prereqs(B), { prerequisites: [], curriculumId: clcCurriculum }),
      await as(admin.token).patch(groupPath(), { creditsTotalMin: -4 }),
      await as(admin.token).patch(groupPath(), { curriculumId: clcCurriculum }),
      await as(maintainer.token).patch(`/api/admin/catalog/courses/${E}`, { code: 'ZZ0' }),
      await as(maintainer.token).post('/api/admin/catalog/courses', { code: 'Z', nameVi: 'x', credits: 1 }),
      await as(admin.token).post(`/api/admin/programs/not-a-uuid/cohorts/${apcs2024}/requirement-groups`, { name: 'x', kind: 'elective' }),
    ];
    for (const response of bad) expect([response.status, response.body.code]).toEqual([400, 'validation_failed']);
    expect((await readGroup('APCS', 2024, groupName)).courses.find((c) => c.code === B)!.prerequisites).toBeNull();
  });

  it('names the field and the rule of each problem of an invalid body, beside the English message list (#154)', async () => {
    const response = await as(admin.token).patch(groupPath(), { name: '', creditsTotalMin: -4, curriculumId: clcCurriculum });
    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      statusCode: 400,
      code: 'validation_failed',
      message: ['curriculumId: property curriculumId should not exist', 'name should not be empty', 'creditsTotalMin must not be less than 0'],
      fieldErrors: [
        { field: 'curriculumId', rule: 'whitelistValidation', each: false, values: {}, message: 'curriculumId: property curriculumId should not exist' },
        { field: 'name', rule: 'isNotEmpty', each: false, values: {}, message: 'name should not be empty' },
        { field: 'creditsTotalMin', rule: 'min', each: false, values: { min: 0 }, message: 'creditsTotalMin must not be less than 0' },
      ],
    });
  });

  it('names the field, the rule and the values in a validation answer a service builds, keeping its one sentence', async () => {
    const refused = async (response: request.Test) => (await response.expect(400)).body;
    const problem = (field: string, rule: string, message: string, values: object) => ({ statusCode: 400, code: 'validation_failed', message, fieldErrors: [{ field, rule, each: false, values, message }] });
    const oneGroup = (kind: string, totals: object) => as(admin.token).post(`${cohort(apcs, apcs2024)}/requirement-groups`, { name: 'x', kind, ...totals });
    const badCode = '"cs.101" is not a course code (letters A-Z and digits, 2 to 20)';
    expect(await refused(as(admin.token).put(prereqs('cs.101'), { prerequisites: [] }))).toEqual(problem('courseCode', 'isCourseCode', `courseCode: ${badCode}`, { value: 'cs.101' }));
    expect(await refused(as(admin.token).put(prereqs(B), { prerequisites: [D, 'cs.101'] }))).toEqual(problem('prerequisites.1', 'isCourseCode', `prerequisites[1]: ${badCode}`, { value: 'cs.101' }));
    expect(await refused(as(admin.token).put(prereqs(B), { prerequisites: [D, D] }))).toEqual(problem('prerequisites', 'prerequisiteRepeated', `prerequisites: ${D} listed more than once`, { codes: [D] }));
    expect(await refused(as(admin.token).put(prereqs(A), { prerequisites: [E] }))).toEqual(
      problem('prerequisites', 'prerequisiteOutsideCurriculum', `prerequisites: ${E} not a course of this curriculum; link it to a group first`, { codes: [E] }),
    );
    expect(await refused(oneGroup('compulsory', { creditsTotalMin: 8 }))).toEqual(
      problem('creditsTotalMin', 'minimumOnCompulsoryGroup', 'creditsTotalMin: a compulsory group stores creditsTotal, not a minimum (ADR 0005)', {}),
    );
    expect(await refused(oneGroup('elective', { creditsTotal: 8 }))).toEqual(
      problem('creditsTotal', 'fixedTotalOnElectiveGroup', 'creditsTotal: an elective group stores creditsTotalMin, not a fixed total (ADR 0005)', {}),
    );
    expect(await refused(as(admin.token).post(`/api/admin/programs/not-a-uuid/cohorts/${apcs2024}/requirement-groups`, { name: 'x', kind: 'elective' }))).toEqual(problem('programId', 'isUuid', 'programId: must be a UUID', {}));
    expect(await refused(as(manager.token).put(`/api/admin/access/users/${maintainer.userId}/global/nobody`))).toEqual(
      problem('permission', 'isIn', `permission: must be one of ${GLOBAL_PERMISSIONS.join(', ')}`, { allowed: [...GLOBAL_PERMISSIONS] }),
    );
  });

  it('sets prerequisites, then rejects a cycle and names it, saving nothing', async () => {
    expect((await as(admin.token).put(prereqs(B.toLowerCase()), { prerequisites: [` ${A.toLowerCase()} `] }).expect(200)).body).toEqual({ courseCode: B, prerequisites: [A] });
    await as(admin.token).put(prereqs(C), { prerequisites: [B] }).expect(200);
    await as(admin.token).put(prereqs(D), { prerequisites: [] }).expect(200);

    const cycle = await as(admin.token).put(prereqs(A), { prerequisites: [C] }).expect(400);
    expect(cycle.body).toMatchObject({ code: 'prerequisite_cycle', cycle: [A, C, B, A] });
    const self = await as(admin.token).put(prereqs(A), { prerequisites: [A] }).expect(400);
    expect(self.body).toMatchObject({ code: 'prerequisite_cycle', cycle: [A, A] });
    expect((await as(admin.token).put(prereqs(A), { prerequisites: [E] }).expect(400)).body.code).toBe('validation_failed');
    await as(admin.token).put(prereqs(E), { prerequisites: [] }).expect(404);
    await as(admin.token).put(prereqs(A), { prerequisites: [D, D] }).expect(400);
    const rows = await db.query('SELECT 1 FROM course_prerequisite_lists WHERE curriculum_id = $1 AND course_code = $2', [apcs2024, A]);
    expect(rows).toEqual([]);
  });

  it('serves the prerequisites on the read API, with null for a course nothing was recorded for', async () => {
    const group = await readGroup('APCS', 2024, groupName);
    const byCode = Object.fromEntries(group.courses.map((c) => [c.code, c.prerequisites]));
    expect(byCode).toEqual({ [A]: null, [B]: [A], [C]: [B], [D]: [] });
    const { body } = await as(admin.token).get('/api/programs/APCS/curricula/2024').expect(200);
    const seeded = (body.requirementGroups as ReadGroup[]).filter((g) => g.name !== groupName).flatMap((g) => g.courses);
    expect(seeded.length).toBeGreaterThan(0);
    for (const c of seeded) expect([c.code, c.prerequisites, c.offeringTerms]).toEqual([c.code, c.code === 'CS470' ? ['CS469'] : [], null]);
  });

  it('round-trips offering terms, and clears both kinds back to not recorded', async () => {
    expect((await as(admin.token).put(offerings(A), { terms: [3, 1] }).expect(200)).body).toEqual({ courseCode: A, terms: [1, 3] });
    expect((await readGroup('APCS', 2024, groupName)).courses.find((c) => c.code === A)!.offeringTerms).toEqual([1, 3]);
    await as(admin.token).put(offerings(A), { terms: [2] }).expect(200);
    expect((await readGroup('APCS', 2024, groupName)).courses.find((c) => c.code === A)!.offeringTerms).toEqual([2]);
    for (const terms of [[], [4], [0], [1, 1], ['1']]) expect((await as(admin.token).put(offerings(A), { terms }).expect(400)).body.code).toBe('validation_failed');

    await as(admin.token).put(offerings(D), { terms: [1] }).expect(200);
    expect((await as(admin.token).delete(offerings(D)).expect(200)).body).toEqual({ courseCode: D, terms: null });
    expect((await as(admin.token).delete(prereqs(D)).expect(200)).body).toEqual({ courseCode: D, prerequisites: null });
    const d = (await readGroup('APCS', 2024, groupName)).courses.find((c) => c.code === D)!;
    expect([d.prerequisites, d.offeringTerms]).toEqual([null, null]);
  });

  it('leaves nothing of an admin write that fails after its first statement', async () => {
    const failInsert = 'zz_e2e_fail_offering_insert';
    const terms = async () =>
      ((await db.query('SELECT term_number FROM course_offering_terms WHERE curriculum_id = $1 AND course_code = $2 ORDER BY term_number', [apcs2024, D])) as { term_number: number }[]).map((r) => r.term_number);
    await as(admin.token).put(offerings(D), { terms: [1, 2] }).expect(200);
    await db.query(`ALTER TABLE course_offering_terms ADD CONSTRAINT ${failInsert} CHECK (course_code <> '${D}') NOT VALID`);
    try {
      await as(admin.token).put(offerings(D), { terms: [3] }).expect(500);
    } finally {
      await db.query(`ALTER TABLE course_offering_terms DROP CONSTRAINT ${failInsert}`);
    }
    expect(await terms()).toEqual([1, 2]);
    await as(admin.token).delete(offerings(D)).expect(200);
  });

  it('records, serves and clears a registration rule of a course of the cohort (#452, ADR 0022)', async () => {
    expect((await as(admin.token).put(registration(B.toLowerCase()), THESIS_RULE).expect(200)).body).toEqual({ courseCode: B, registrationRule: THESIS_RULE });
    expect((await readGroup('APCS', 2024, groupName)).courses.find((c) => c.code === B)!.registrationRule).toEqual(THESIS_RULE);
    const onlyEarliest = { earliest: { yearOfStudy: 3, number: 3 }, creditMinimum: null, isInternship: false, directlyAfter: null };
    await as(admin.token).put(registration(B), onlyEarliest).expect(200);
    expect(await db.query('SELECT earliest_year_of_study, accumulated_credits_min, credits_min_from_year FROM course_registration_rules WHERE curriculum_id = $1 AND course_code = $2', [apcs2024, B])).toEqual([
      { earliest_year_of_study: 3, accumulated_credits_min: null, credits_min_from_year: null },
    ]);
    const nothing = { earliest: null, creditMinimum: null, isInternship: false, directlyAfter: null };
    expect((await as(admin.token).put(registration(B), nothing).expect(200)).body).toEqual({ courseCode: B, registrationRule: null });
    expect(await db.query('SELECT 1 FROM course_registration_rules WHERE curriculum_id = $1 AND course_code = $2', [apcs2024, B])).toEqual([]);
    expect((await readGroup('APCS', 2024, groupName)).courses.find((c) => c.code === B)!.registrationRule).toBeNull();
    await as(admin.token).put(registration(B), onlyEarliest).expect(200);
    const afterC = { earliest: null, creditMinimum: null, isInternship: false, directlyAfter: C };
    expect((await as(admin.token).put(registration(B), { ...afterC, directlyAfter: C.toLowerCase() }).expect(200)).body).toEqual({ courseCode: B, registrationRule: afterC });
    expect((await readGroup('APCS', 2024, groupName)).courses.find((c) => c.code === B)!.registrationRule).toEqual(afterC);
    const loop = await as(admin.token).put(registration(C), { ...afterC, directlyAfter: B }).expect(400);
    expect(loop.body.fieldErrors).toMatchObject([{ field: 'directlyAfter', rule: 'directlyAfterLoop', values: { codes: [C, B, C] } }]);

    expect((await as(admin.token).delete(registration(B)).expect(200)).body).toEqual({ courseCode: B, registrationRule: null });
    expect((await readGroup('APCS', 2024, groupName)).courses.find((c) => c.code === B)!.registrationRule).toBeNull();
    await as(admin.token).delete(registration(B)).expect(200);
  });

  it('refuses what the database refuses, as 4xx answers with a code, saving nothing (#452)', async () => {
    const [{ course_code: internship }] = await db.query('SELECT course_code FROM course_registration_rules WHERE curriculum_id = $1 AND is_internship', [apcs2024]);
    const second = await as(admin.token).put(registration(C), { ...THESIS_RULE, isInternship: true }).expect(409);
    expect(second.body).toEqual({
      statusCode: 409,
      code: 'duplicate_internship',
      message: `${internship} is already the internship of this curriculum; clear that first`,
      references: [`${internship} is the internship`],
    });
    const invalid = [
      { ...THESIS_RULE, earliest: { yearOfStudy: 0, number: 1 } },
      { ...THESIS_RULE, earliest: { yearOfStudy: 4 } },
      { ...THESIS_RULE, creditMinimum: { credits: 0, from: { year: 2026, number: 1 } } },
      { ...THESIS_RULE, creditMinimum: { credits: 140, from: { year: 1999, number: 1 } } },
      { ...THESIS_RULE, creditMinimum: { credits: 140, from: { year: 2026, number: 4 } } },
      { ...THESIS_RULE, creditMinimum: { credits: 140 } },
      { earliest: null, creditMinimum: null },
      { earliest: null, creditMinimum: null, isInternship: false },
      { ...THESIS_RULE, directlyAfter: 7 },
      { ...THESIS_RULE, directlyAfter: C },
      { ...THESIS_RULE, directlyAfter: E },
      { ...THESIS_RULE, curriculumId: clcCurriculum },
    ];
    for (const body of invalid) expect([body, (await as(admin.token).put(registration(C), body)).body.code]).toEqual([body, 'validation_failed']);
    expect((await as(admin.token).put(registration(E), THESIS_RULE).expect(404)).body.code).toBe('not_found');
    await as(admin.token).put(`${cohort(apcs, clcCurriculum)}/courses/${C}/registration-rule`, THESIS_RULE).expect(404);
    expect((await as(admin.token).put(`${cohort(clc, clcCurriculum)}/courses/${C}/registration-rule`, THESIS_RULE).expect(403)).body.code).toBe('permission_required');
    expect(await db.query('SELECT 1 FROM course_registration_rules WHERE course_code = ANY($1)', [[C, E]])).toEqual([]);
  });

  it("replaces a group's options, serves them, guards the unlink, and records none for []", async () => {
    const saved = await as(admin.token).put(options(), { options: [[` ${A.toLowerCase()} `], [C, B]] }).expect(200);
    expect(saved.body).toEqual({ requirementGroupId: group2024, options: [[A], [B, C]] });
    expect((await readGroup('APCS', 2024, groupName)).options).toEqual([[A], [B, C]]);
    const unlink = await as(admin.token).delete(`${groupPath()}/courses/${A}`).expect(409);
    expect(unlink.body).toMatchObject({ code: 'referenced_item', references: [`an option of the group names ${A}`] });

    const outside = await as(admin.token).put(options(), { options: [[A, E]] }).expect(400);
    expect(outside.body.fieldErrors).toEqual([
      { field: 'options', rule: 'optionCourseOutsideGroup', each: false, values: { codes: [E] }, message: `options: ${E} not a course of this group; link it to the group first` },
    ]);
    const tooMany = Array.from({ length: MAX_OPTION_COURSES + 1 }, (_, i) => `ZZ${1000 + i}`);
    expect((await as(admin.token).put(options(), { options: [[A], tooMany] }).expect(400)).body.fieldErrors).toMatchObject([{ field: 'options.1', rule: 'arrayMaxSize', values: { max: MAX_OPTION_COURSES } }]);
    const repeated = await as(admin.token).put(options(), { options: [[A], [B, B.toLowerCase()]] }).expect(400);
    expect(repeated.body.fieldErrors).toEqual([{ field: 'options.1', rule: 'optionCourseRepeated', each: false, values: { codes: [B] }, message: `options[1]: ${B} listed more than once` }]);
    for (const body of [{ options: [[]] }, { options: [A] }, { options: [[7]] }, { options: [['cs.1']] }, {}]) {
      expect([body, (await as(admin.token).put(options(), body)).body.code]).toEqual([body, 'validation_failed']);
    }
    await as(admin.token).put(`${cohort(apcs, apcs2024)}/requirement-groups/${randomUUID()}/options`, { options: [] }).expect(404);
    expect((await readGroup('APCS', 2024, groupName)).options).toEqual([[A], [B, C]]);

    expect((await as(admin.token).put(options(), { options: [] }).expect(200)).body).toEqual({ requirementGroupId: group2024, options: [] });
    expect((await readGroup('APCS', 2024, groupName)).options).toEqual([]);
  });

  it('serves the seeded graduation options and registration rules of APCS 2024 on the read API', async () => {
    const { body } = await as(stranger.token).get('/api/programs/APCS/curricula/2024').expect(200);
    const groups = body.requirementGroups as ReadGroup[];
    expect(groups.find((g) => g.options.length)?.options).toEqual([['CS468'], ['CS469', 'CS470']]);
    const rules = Object.fromEntries(groups.flatMap((g) => g.courses).filter((c) => c.registrationRule).map((c) => [c.code, c.registrationRule]));
    expect(rules.CS468).toEqual(THESIS_RULE);
    expect(rules.CS404).toEqual({ earliest: { yearOfStudy: 3, number: 3 }, creditMinimum: null, isInternship: true, directlyAfter: null });
    expect(rules.CS470).toMatchObject({ directlyAfter: 'CS469' });
  });

  it('refuses to replace a list that someone else changed since the sender saw it, and saves nothing', async () => {
    const a = as(admin.token);
    const stale = async (answer: request.Test) => expect((await answer.expect(409)).body).toMatchObject({ code: 'list_changed' });
    const code = testCode('S');
    await as(maintainer.token).post('/api/admin/catalog/courses', { code, nameVi: `Học phần ${code}`, credits: 4 }).expect(201);
    await a.put(`${groupPath()}/courses/${code}`).expect(204);
    const seen = async () => (await readGroup('APCS', 2024, groupName)).courses.find((c) => c.code === code)!;

    await a.put(prereqs(code), { prerequisites: [A], expected: null }).expect(200);
    await stale(a.put(prereqs(code), { prerequisites: [B], expected: null }));
    await stale(a.put(prereqs(code), { prerequisites: [B], expected: [] }));
    await stale(a.delete(prereqs(code)).send({ expected: [B] }));
    expect((await seen()).prerequisites).toEqual([A]);
    await a.put(prereqs(code), { prerequisites: [B, A], expected: [A] }).expect(200);
    await a.delete(prereqs(code)).send({ expected: [B, A] }).expect(200);

    await a.put(offerings(code), { terms: [3, 1], expected: null }).expect(200);
    await stale(a.put(offerings(code), { terms: [2], expected: null }));
    await stale(a.delete(offerings(code)).send({ expected: [1] }));
    expect((await seen()).offeringTerms).toEqual([1, 3]);
    await a.delete(offerings(code)).send({ expected: [1, 3] }).expect(200);

    await a.put(registration(code), { ...THESIS_RULE, expected: null }).expect(200);
    await stale(a.put(registration(code), { ...THESIS_RULE, isInternship: true, expected: null }));
    await stale(a.delete(registration(code)).send({ expected: { ...THESIS_RULE, earliest: null } }));
    expect((await seen()).registrationRule).toEqual(THESIS_RULE);
    const rule = (await seen()).registrationRule;
    await a.delete(registration(code)).send({ expected: rule }).expect(200);

    const recorded = async () => (await readGroup('APCS', 2024, groupName)).options;
    await a.put(options(), { options: [[B, A], [C]], expected: [] }).expect(200);
    await stale(a.put(options(), { options: [[D]], expected: [] }));
    await stale(a.put(options(), { options: [[D]], expected: [[C], [A, B]] }));
    expect(await recorded()).toEqual([[A, B], [C]]);
    await a.put(options(), { options: [[B, A], [C]], expected: [[B, A], [C]] }).expect(200);
    await a.put(options(), { options: [], expected: await recorded() }).expect(200);
    await a.delete(`${groupPath()}/courses/${code}`).expect(204);
  });

  it('treats a group name typed in decomposed form (NFD) as the same name', async () => {
    const name = `Tự chọn ${suffix}`;
    const a = as(admin.token);
    const groups = `${cohort(apcs, apcs2024)}/requirement-groups`;
    const { body } = await a.post(groups, { name: name.normalize('NFD'), kind: 'elective' }).expect(201);
    expect(body.name).toBe(name);
    await db.query('UPDATE requirement_groups SET name = $2, name_en = $3 WHERE id = $1', [body.id, name.normalize('NFD'), 'Electives']);
    expect((await a.post(groups, { name, kind: 'elective' }).expect(409)).body.code).toBe('duplicate_name');
    await a.patch(`${groups}/${body.id}`, { name }).expect(200);
    expect(await db.query('SELECT name_en FROM requirement_groups WHERE id = $1', [body.id])).toEqual([{ name_en: 'Electives' }]);
    await a.delete(`${groups}/${body.id}`).expect(204);
  });

  it('keeps an untouched curriculum at not recorded, and another cohort of the same program as the seed left it', async () => {
    for (const [program, year, prerequisites] of [[clcCode, 2025, null], ['APCS', 2025, []]] as const) {
      const { body } = await as(stranger.token).get(`/api/programs/${program}/curricula/${year}`).expect(200);
      const courses = (body.requirementGroups as ReadGroup[]).flatMap((g) => g.courses);
      expect(courses.length).toBeGreaterThan(0);
      for (const c of courses) {
        expect([c.code, c.prerequisites, c.offeringTerms]).toEqual([c.code, program === 'APCS' && c.code === 'CS470' ? ['CS469'] : prerequisites, null]);
      }
    }
  });

  it('warns before changing a shared course, lists the curricula, and applies only the confirmed impact', async () => {
    await as(admin.token).put(`${cohort(apcs, apcs2025)}/requirement-groups/${group2025}/courses/${A}`).expect(204);
    const m = as(maintainer.token);
    const warn = await m.patch(`/api/admin/catalog/courses/${A}`, { credits: 3 }).expect(409);
    expect(warn.body).toMatchObject({ code: 'impact_confirmation_required', reviewVersion: expect.any(String) });
    expect(warn.body.affectedCurricula).toEqual([
      { curriculumId: apcs2024, curriculumCode: 'APCS2024', programCode: 'APCS', cohortYear: 2024 },
      { curriculumId: apcs2025, curriculumCode: 'APCS2025', programCode: 'APCS', cohortYear: 2025 },
    ]);
    expect((await m.patch(`/api/admin/catalog/courses/${A}`, { credits: 3, confirmImpact: 'stale' }).expect(409)).body.code).toBe('impact_changed');
    expect((await m.patch(`/api/admin/catalog/courses/${A}`, { credits: 2, confirmImpact: warn.body.reviewVersion }).expect(409)).body.code).toBe('impact_changed');

    await as(admin.token).delete(`${cohort(apcs, apcs2025)}/requirement-groups/${group2025}/courses/${A}`).expect(204);
    const changed = await m.patch(`/api/admin/catalog/courses/${A}`, { credits: 3, confirmImpact: warn.body.reviewVersion }).expect(409);
    expect(changed.body.code).toBe('impact_changed');
    expect(changed.body.affectedCurricula.map((c: { curriculumCode: string }) => c.curriculumCode)).toEqual(['APCS2024']);
    expect((await readGroup('APCS', 2024, groupName)).courses.find((c) => c.code === A)!.credits).toBe(4);

    const saved = await m.patch(`/api/admin/catalog/courses/${A}`, { credits: 3, confirmImpact: changed.body.reviewVersion }).expect(200);
    expect(saved.body).toMatchObject({ code: A, credits: 3 });
    expect((await readGroup('APCS', 2024, groupName)).courses.find((c) => c.code === A)!.credits).toBe(3);
    expect((await m.patch(`/api/admin/catalog/courses/${E}`, { nameEn: 'Course E' }).expect(200)).body).toMatchObject({ code: E, nameEn: 'Course E' });
    expect((await m.post('/api/admin/catalog/courses', { code: E, nameVi: 'x', credits: 1 }).expect(409)).body.code).toBe('duplicate_code');
  });

  it('refuses to strand a rule: no unlinking a required course, no deleting a linked group or course', async () => {
    const unlink = await as(admin.token).delete(`${groupPath()}/courses/${A}`).expect(409);
    expect(unlink.body).toMatchObject({ code: 'referenced_item', references: expect.arrayContaining([`${B} requires ${A}`, `offering terms of ${A} are recorded`]) });
    expect((await as(admin.token).delete(groupPath()).expect(409)).body.code).toBe('referenced_item');
    expect((await as(maintainer.token).delete(`/api/admin/catalog/courses/${A}`).expect(409)).body.code).toBe('referenced_item');
    await as(admin.token).delete(`${groupPath()}/courses/${D}`).expect(204);
    await as(maintainer.token).delete(`/api/admin/catalog/courses/${E}`).expect(204);
    await as(maintainer.token).delete(`/api/admin/catalog/courses/${E}`).expect(404);
  });

  it('refuses to delete a catalog course that a saved plan places, which names it by plain code', async () => {
    await as(maintainer.token).post('/api/admin/catalog/courses', { code: F, nameVi: `Học phần ${F}`, credits: 4 }).expect(201);
    const student = await signedInUser(app);
    try {
      const [{ id: planId }] = await db.query(`INSERT INTO plans (user_id, curriculum_id, name) VALUES ($1, $2, 'zz-e2e') RETURNING id`, [student.userId, apcs2024]);
      await db.query(`INSERT INTO plan_placements (plan_id, user_id, term_year, term_number, position, course_code) VALUES ($1, $2, 2025, 1, 0, $3)`, [planId, student.userId, F]);
      const refused = await as(maintainer.token).delete(`/api/admin/catalog/courses/${F}`).expect(409);
      expect(refused.body).toMatchObject({ code: 'referenced_item', references: ['1 saved plans place it'] });
      await db.query('DELETE FROM plan_placements WHERE plan_id = $1', [planId]);
      await as(maintainer.token).delete(`/api/admin/catalog/courses/${F}`).expect(204);
    } finally {
      await db.query('DELETE FROM users WHERE id = $1', [student.userId]);
    }
  });

  it('refuses to delete an empty group that a saved plan names, and says only that plans use it', async () => {
    const empty = (await as(admin.token).post(`${cohort(apcs, apcs2024)}/requirement-groups`, { name: `${groupName} slot`, kind: 'elective' }).expect(201)).body.id;
    const path = `${cohort(apcs, apcs2024)}/requirement-groups/${empty}`;
    const student = await signedInUser(app);
    try {
      const [{ id: planId }] = await db.query(`INSERT INTO plans (user_id, curriculum_id, name) VALUES ($1, $2, 'zz-e2e') RETURNING id`, [student.userId, apcs2024]);
      for (const position of [0, 1]) {
        await db.query(
          'INSERT INTO plan_placements (plan_id, user_id, term_year, term_number, position, requirement_group_id, slot_credits) VALUES ($1, $2, 2025, 1, $3, $4, 4)',
          [planId, student.userId, position, empty],
        );
      }
      const refused = await as(admin.token).delete(path).expect(409);
      expect(refused.body).toEqual({ statusCode: 409, code: 'referenced_item', message: 'Saved plans use the group; it stays while they name it', references: ['1 saved plans use it'] });
      expect(JSON.stringify(refused.body)).not.toContain(planId);
      expect(JSON.stringify(refused.body)).not.toContain(student.userId);
      expect((await db.query('SELECT 1 FROM requirement_groups WHERE id = $1', [empty])).length).toBe(1);
    } finally {
      await db.query('DELETE FROM users WHERE id = $1', [student.userId]);
    }
    await as(admin.token).delete(path).expect(204);
  });

  it('looks into every table with a key to a course or a group before it deletes one', async () => {
    const keysTo = async (table: string): Promise<string[]> => {
      const rows: { key: string }[] = await db.query(
        `SELECT format('%s.%s', k.conrelid::regclass, a.attname) AS key FROM pg_constraint k
         JOIN pg_attribute a ON a.attrelid = k.conrelid AND a.attnum = ANY(k.conkey)
         WHERE k.contype = 'f' AND k.confrelid = $1::regclass ORDER BY 1`,
        [table],
      );
      return rows.map((row) => row.key);
    };
    const counted = COURSE_REFERENCE_COUNTS.map(({ table, column }) => `${table}.${column}`);
    expect((await keysTo('courses')).filter((key) => !counted.includes(key))).toEqual(['requirement_group_courses.course_code']);
    expect(await keysTo('requirement_groups')).toEqual([
      'combined_minimum_groups.requirement_group_id',
      'plan_placements.requirement_group_id',
      'requirement_group_courses.requirement_group_id',
      'requirement_group_option_courses.requirement_group_id',
      'requirement_group_overflows.from_group_id',
      'requirement_group_overflows.to_group_id',
    ]);
  });

  it("stores the credit total a group's kind uses, and refuses the other kind's total", async () => {
    const groups = `${cohort(apcs, apcs2025)}/requirement-groups`;
    const name = `${groupName} totals`;
    const created = await as(admin.token).post(groups, { name, kind: 'compulsory', creditsTotal: 12 }).expect(201);
    expect(created.body).toMatchObject({ name, kind: 'compulsory', creditsTotal: 12, creditsTotalMin: null });
    const path = `${groups}/${created.body.id}`;
    const stored = () => db.query('SELECT kind, credits_total, credits_total_min FROM requirement_groups WHERE id = $1', [created.body.id]);
    const refused = [
      await as(admin.token).post(groups, { name: `${name} 2`, kind: 'compulsory', creditsTotalMin: 8 }),
      await as(admin.token).post(groups, { name: `${name} 2`, kind: 'elective', creditsTotal: 8 }),
      await as(admin.token).patch(path, { kind: 'elective' }),
      await as(admin.token).patch(path, { creditsTotalMin: 8 }),
      await as(admin.token).patch(path, { creditsTotal: 1.5 }),
    ];
    for (const response of refused) expect([response.status, response.body.code]).toEqual([400, 'validation_failed']);
    expect(refused[0]!.body.message).toContain('creditsTotalMin: a compulsory group stores creditsTotal, not a minimum (ADR 0005)');
    expect(refused[2]!.body.message).toContain('creditsTotal: an elective group stores creditsTotalMin, not a fixed total (ADR 0005)');
    expect(await stored()).toEqual([{ kind: 'compulsory', credits_total: 12, credits_total_min: null }]);
    expect(await db.query('SELECT 1 FROM requirement_groups WHERE name = $1', [`${name} 2`])).toEqual([]);

    const switched = await as(admin.token).patch(path, { kind: 'elective', creditsTotal: null, creditsTotalMin: 8 }).expect(200);
    expect(switched.body).toMatchObject({ kind: 'elective', creditsTotal: null, creditsTotalMin: 8 });
    const { body } = await as(stranger.token).get('/api/programs/APCS/curricula/2025').expect(200);
    expect((body.requirementGroups as { name: string }[]).find((g) => g.name === name)).toMatchObject({ kind: 'elective', creditsTotal: null, creditsTotalMin: 8 });
    expect((await as(admin.token).patch(path, { officialNotes: 'synthetic' }).expect(200)).body).toMatchObject({ creditsTotalMin: 8 });
    expect((await as(admin.token).patch(path, { creditsTotalMin: null }).expect(200)).body).toMatchObject({ creditsTotal: null, creditsTotalMin: null });
    await as(admin.token).delete(path).expect(204);
  });

  it('renames a group, refuses a duplicate name, and deletes an empty group', async () => {
    const renamed = await as(admin.token).patch(`${cohort(apcs, apcs2025)}/requirement-groups/${group2025}`, { name: `${groupName} 2`, officialNotes: 'synthetic' }).expect(200);
    expect(renamed.body).toMatchObject({ id: group2025, name: `${groupName} 2`, kind: 'elective', officialNotes: 'synthetic', creditsTotalMin: null });
    await as(admin.token).patch(`${cohort(apcs, apcs2025)}/requirement-groups/${group2025}`, { name: groupName }).expect(200);
    expect((await as(admin.token).post(`${cohort(apcs, apcs2025)}/requirement-groups`, { name: groupName, kind: 'compulsory' }).expect(409)).body.code).toBe('duplicate_name');
    await as(admin.token).delete(`${cohort(apcs, apcs2025)}/requirement-groups/${group2025}`).expect(204);
    await as(admin.token).delete(`${cohort(apcs, apcs2025)}/requirement-groups/${group2025}`).expect(404);
  });

  it.each([
    { edit: 'the name', change: { name: 'Synthetic corrected name' }, english: { name_en: null, official_notes_en: 'English notes' } },
    { edit: 'the notes', change: { officialNotes: 'Synthetic corrected notes' }, english: { name_en: 'English name', official_notes_en: null } },
    { edit: 'neither text', change: { name: 'Synthetic bilingual group', officialNotes: 'Synthetic notes', creditsTotalMin: 4 }, english: { name_en: 'English name', official_notes_en: 'English notes' } },
  ])('clears only the English text whose Vietnamese source changed: $edit', async ({ change, english }) => {
    const groups = `${cohort(apcs, apcs2025)}/requirement-groups`;
    const { body } = await as(admin.token).post(groups, { name: 'Synthetic bilingual group', kind: 'elective', officialNotes: 'Synthetic notes' }).expect(201);
    await db.query(`UPDATE requirement_groups SET name_en = 'English name', official_notes_en = 'English notes' WHERE id = $1`, [body.id]);
    await as(admin.token).patch(`${groups}/${body.id}`, change).expect(200);
    expect(await db.query('SELECT name_en, official_notes_en FROM requirement_groups WHERE id = $1', [body.id])).toEqual([english]);
    await as(admin.token).delete(`${groups}/${body.id}`).expect(204);
  });

  it('blocks the next write once a grant is revoked', async () => {
    const helper = await signedInUser(app);
    try {
      await as(manager.token).put(`/api/admin/access/users/${helper.userId}/programs/${apcs}`).expect(200);
      await as(helper.token).put(offerings(C), { terms: [1, 2] }).expect(200);
      const grants = await as(manager.token).delete(`/api/admin/access/users/${helper.userId}/programs/${apcs}`).expect(200);
      expect(grants.body).toEqual({ userId: helper.userId, programs: [], permissions: [] });
      expect((await as(helper.token).put(offerings(C), { terms: [1] }).expect(403)).body.permission).toBe('program_admin');
    } finally {
      await db.query('DELETE FROM users WHERE id = $1', [helper.userId]);
    }
  });

  it("shows a user's grants to an access manager, with who granted them, and exports them to their recipient", async () => {
    const { body } = await as(manager.token).get(`/api/admin/access/users/${admin.userId}/grants`).expect(200);
    expect(body).toEqual({
      userId: admin.userId,
      programs: [{ programId: apcs, programCode: 'APCS', grantedAt: expect.any(String), grantedBy: manager.userId }],
      permissions: [],
    });
    await as(manager.token).get(`/api/admin/access/users/${randomUUID()}/grants`).expect(404);
    const exported = await as(admin.token).get('/api/users/me/export').expect(200);
    expect(exported.body.tables.program_admin_grants).toEqual([{ user_id: admin.userId, program_id: apcs, granted_at: expect.any(String), granted_by: manager.userId }]);
    expect(exported.body.tables.global_admin_grants).toEqual([]);
  });

  it.each([
    ['the program list', () => '/api/admin/access/programs'],
    ["a user's grants", () => `/api/admin/access/users/${admin.userId}/grants`],
  ])('serves %s while the admin write lock is held', async (_name, path) => {
    const holder = db.createQueryRunner();
    await holder.startTransaction();
    try {
      await holder.query('SELECT pg_advisory_xact_lock($1)', [SINGLE_KEY_LOCKS.adminWrite]);
      const status = await within(as(manager.token).get(path()).then((response) => response.status), READ_LIMIT_MS);
      expect(status).not.toBe(STILL_WAITING);
      expect(status).toBe(200);
    } finally {
      await holder.rollbackTransaction();
      await holder.release();
    }
  });
});

describe('Access-manager bootstrap and grant lifecycle (e2e)', () => {
  let schema: Awaited<ReturnType<typeof privateSchema>>;
  let access: AccessAdminService;
  const newUser = async (): Promise<string> =>
    (await schema.dataSource.query(`INSERT INTO users (email, password_hash, display_name, consent_at) VALUES ($1, 'x', 'Test Student', now()) RETURNING id`, [`e2e-${randomUUID()}@example.com`]))[0].id;
  const requestDeletion = (id: string, runner: Pick<DataSource, 'query'> = schema.dataSource) =>
    runner.query(`UPDATE users SET deletion_requested_at = now(), purge_after = now() + interval '30 days' WHERE id = $1`, [id]);
  const globalGrants = (id: string) => schema.dataSource.query('SELECT permission, granted_by FROM global_admin_grants WHERE user_id = $1 ORDER BY permission', [id]);
  const programGrants = (id: string) => schema.dataSource.query('SELECT program_id, granted_by FROM program_admin_grants WHERE user_id = $1', [id]);

  beforeAll(async () => {
    schema = await privateSchema('admin_e2e');
    access = new AccessAdminService(new AdminWriteService(schema.dataSource));
  });

  afterAll(async () => {
    await schema?.drop();
  });

  it('refuses an unknown account and one waiting for deletion, then makes the first access manager once', async () => {
    await expect(bootstrapAccessManager(schema.dataSource, randomUUID())).rejects.toThrow(/No account/);
    const leaving = await newUser();
    await requestDeletion(leaving);
    await expect(bootstrapAccessManager(schema.dataSource, leaving)).rejects.toThrow(/waiting for deletion/);

    const first = await newUser();
    const second = await newUser();
    await bootstrapAccessManager(schema.dataSource, first);
    expect(await globalGrants(first)).toEqual([{ permission: 'access_manager', granted_by: null }]);
    await expect(bootstrapAccessManager(schema.dataSource, second)).rejects.toThrow(/already exists/);
    expect(await globalGrants(second)).toEqual([]);
  });

  it('lets only one of two concurrent bootstraps succeed', async () => {
    await schema.dataSource.query(`DELETE FROM global_admin_grants`);
    const [x, y] = [await newUser(), await newUser()];
    const results = await Promise.allSettled([bootstrapAccessManager(schema.dataSource, x), bootstrapAccessManager(schema.dataSource, y)]);
    expect(results.map((r) => r.status).sort()).toEqual(['fulfilled', 'rejected']);
    const [{ n }] = await schema.dataSource.query(`SELECT count(*)::int AS n FROM global_admin_grants WHERE permission = 'access_manager'`);
    expect(n).toBe(1);
  });

  it('delegates, protects the last active access manager, and recovers when the last one is deleted', async () => {
    await schema.dataSource.query(`DELETE FROM global_admin_grants`);
    const lead = await newUser();
    const deputy = await newUser();
    await bootstrapAccessManager(schema.dataSource, lead);
    await expect(access.revokeGlobal(lead, lead, 'access_manager')).rejects.toMatchObject({ response: { code: 'last_access_manager' } });

    await access.grantGlobal(lead, deputy, 'access_manager');
    await access.grantGlobal(lead, deputy, 'catalog_maintainer');
    await access.grantGlobal(deputy, deputy, 'catalog_maintainer');
    expect(await globalGrants(deputy)).toEqual([
      { permission: 'access_manager', granted_by: lead },
      { permission: 'catalog_maintainer', granted_by: lead },
    ]);
    await access.revokeGlobal(deputy, lead, 'access_manager');
    await expect(access.revokeGlobal(deputy, deputy, 'access_manager')).rejects.toMatchObject({ response: { code: 'last_access_manager' } });
    await expect(access.grantGlobal(lead, lead, 'access_manager')).rejects.toMatchObject({ response: { code: 'permission_required' } });

    await requestDeletion(deputy);
    await expect(access.grantGlobal(deputy, lead, 'access_manager')).rejects.toMatchObject({ response: { code: 'account_deletion_pending' } });
    await bootstrapAccessManager(schema.dataSource, lead);
    expect(await globalGrants(lead)).toEqual([{ permission: 'access_manager', granted_by: null }]);
  });

  it('refuses to grant anything to an account waiting for deletion or to no account', async () => {
    await schema.dataSource.query(`DELETE FROM global_admin_grants`);
    const lead = await newUser();
    const leaving = await newUser();
    await bootstrapAccessManager(schema.dataSource, lead);
    await requestDeletion(leaving);
    await expect(access.grantGlobal(lead, leaving, 'catalog_maintainer')).rejects.toMatchObject({ response: { code: 'recipient_deletion_pending' } });
    await expect(access.grantProgram(lead, leaving, randomUUID())).rejects.toMatchObject({ response: { code: 'recipient_deletion_pending' } });
    await expect(access.grantGlobal(lead, randomUUID(), 'catalog_maintainer')).rejects.toMatchObject({ response: { code: 'not_found' } });
    expect(await globalGrants(leaving)).toEqual([]);
  });

  it('makes a grant wait for a deletion request of its recipient that has not committed yet, then refuses it and stores nothing', async () => {
    await schema.dataSource.query(`DELETE FROM global_admin_grants`);
    const lead = await newUser();
    const leaving = await newUser();
    const [{ id: program }] = await schema.dataSource.query(`INSERT INTO programs (code, name_vi) VALUES ('ZZ-RACE', 'Chương trình thử') RETURNING id`);
    await bootstrapAccessManager(schema.dataSource, lead);
    const deletion = schema.dataSource.createQueryRunner();
    await deletion.startTransaction();
    try {
      const pid = await backendPid(deletion);
      await requestDeletion(leaving, deletion);
      const granting = access.grantProgram(lead, leaving, program).catch((error: unknown) => error);
      await waitUntilConnectionsQueuedBehind(schema.dataSource, pid);
      await deletion.commitTransaction();
      expect(await granting).toMatchObject({ response: { code: 'recipient_deletion_pending' } });
    } finally {
      if (deletion.isTransactionActive) await deletion.rollbackTransaction();
      await deletion.release();
    }
    expect(await programGrants(leaving)).toEqual([]);
  });

  it("keeps a grant when its granter is purged, and deletes it with its recipient's account", async () => {
    await schema.dataSource.query(`DELETE FROM global_admin_grants`);
    const granter = await newUser();
    const recipient = await newUser();
    const [{ id: program }] = await schema.dataSource.query(`INSERT INTO programs (code, name_vi) VALUES ('ZZ-PURGE', 'Chương trình thử') RETURNING id`);
    await bootstrapAccessManager(schema.dataSource, granter);
    await access.grantGlobal(granter, recipient, 'catalog_maintainer');
    await schema.dataSource.query('INSERT INTO program_admin_grants (user_id, program_id, granted_by) VALUES ($1, $2, $3)', [recipient, program, granter]);
    expect(await programGrants(recipient)).toEqual([{ program_id: program, granted_by: granter }]);
    await schema.dataSource.query('DELETE FROM users WHERE id = $1', [granter]);
    expect(await globalGrants(recipient)).toEqual([{ permission: 'catalog_maintainer', granted_by: null }]);
    expect(await programGrants(recipient)).toEqual([{ program_id: program, granted_by: null }]);
    await schema.dataSource.query('DELETE FROM users WHERE id = $1', [recipient]);
    expect(await globalGrants(recipient)).toEqual([]);
    expect(await programGrants(recipient)).toEqual([]);
  });
});
