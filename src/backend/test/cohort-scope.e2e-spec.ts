import type { INestApplication } from '@nestjs/common';
import type { OpenAPIObject } from '@nestjs/swagger';
import { DataSource } from 'typeorm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type Account, authed, grantGlobal, grantProgram, runSuffix } from './support/admin.js';
import { bootApp } from './support/app.js';
import { signedInUser } from './support/users.js';

const COHORT = '/api/admin/programs/{programId}/cohorts/{curriculumId}';
const COURSE = `${COHORT}/courses/{courseCode}`;
const GROUP = `${COHORT}/requirement-groups/{groupId}`;
const METHODS = ['get', 'post', 'put', 'patch', 'delete'] as const;
type Method = (typeof METHODS)[number];

describe('Cohort routes and the program in their path (e2e)', () => {
  let app: INestApplication;
  let db: DataSource;
  const as = authed(() => app);

  const suffix = runSuffix();
  const course = `ZZ${suffix}A`;
  const groupName = `zz scope ${suffix}`;
  const csv = `requirement_group_name,course_code\n${groupName},${course}\n`;
  const code = (letter: string) => `ZZ-${suffix}-${letter}`;

  let neighbour: Account;
  let owner: Account;
  let manager: Account;
  let neighbourProgram: string;
  let ownProgram: string;
  let curriculumId: string;
  let groupId: string;
  let requests: [route: string, body: object][];

  const send = (caller: Account, programId: string, route: string, body: object) => {
    const [method, template] = route.split(' ') as [Uppercase<Method>, string];
    const values: Record<string, string> = { programId, curriculumId, groupId, courseCode: course };
    return as(caller)[method.toLowerCase() as Method](template.replace(/\{(\w+)\}/g, (_, name: string) => values[name]!), body);
  };
  const answersTo = async (caller: Account, programId: string) => {
    const answers: [route: string, accepted: boolean, message: unknown][] = [];
    for (const [route, body] of requests) {
      const response = await send(caller, programId, route, body);
      answers.push([route, response.ok, response.body.message]);
    }
    return answers;
  };
  const created = async (caller: Account, path: string, body: object): Promise<string> => (await as(caller).post(path, body).expect(201)).body.id;
  const stored = () =>
    db.query(
      `SELECT to_jsonb(c) AS cohort,
              (SELECT jsonb_agg(to_jsonb(g) ORDER BY g.id) FROM requirement_groups g WHERE g.curriculum_id = c.id) AS groups,
              (SELECT jsonb_agg(to_jsonb(l) ORDER BY l.course_code) FROM requirement_group_courses l JOIN requirement_groups g ON g.id = l.requirement_group_id WHERE g.curriculum_id = c.id) AS links,
              (SELECT jsonb_agg(to_jsonb(p)) FROM course_prerequisite_lists p WHERE p.curriculum_id = c.id) AS prerequisites,
              (SELECT jsonb_agg(to_jsonb(o)) FROM course_offering_terms o WHERE o.curriculum_id = c.id) AS offerings,
              (SELECT jsonb_agg(to_jsonb(r)) FROM course_registration_rules r WHERE r.curriculum_id = c.id) AS rules
       FROM curriculums c WHERE c.id = $1`,
      [curriculumId],
    );

  beforeAll(async () => {
    app = await bootApp();
    db = app.get(DataSource);
    [neighbour, owner, manager] = await Promise.all([signedInUser(app), signedInUser(app), signedInUser(app)]);
    await grantGlobal(db, manager.userId, 'access_manager', 'catalog_maintainer');
    await as(manager).post('/api/admin/catalog/courses', { code: course, nameVi: `Học phần ${course}`, credits: 4 }).expect(201);
    neighbourProgram = await created(manager, '/api/admin/programs', { code: code('A'), nameVi: 'Chương trình thử A' });
    ownProgram = await created(manager, '/api/admin/programs', { code: code('B'), nameVi: 'Chương trình thử B' });
    await grantProgram(db, neighbour.userId, neighbourProgram);
    await grantProgram(db, owner.userId, ownProgram);
    const cohorts = `/api/admin/programs/${ownProgram}/cohorts`;
    curriculumId = await created(owner, cohorts, { cohortYear: 2024, code: code('B-2024'), nameVi: 'Khóa thử' });
    groupId = await created(owner, `${cohorts}/${curriculumId}/requirement-groups`, { name: groupName, kind: 'elective' });
    const { reviewVersion } = (await as(owner).post(`${cohorts}/${curriculumId}/imports/preview`, { csv }).expect(200)).body;

    requests = [
      [`GET ${COHORT}`, {}],
      [`POST ${COHORT}/imports/preview`, { csv }],
      [`POST ${COHORT}/imports/confirm`, { csv, reviewVersion }],
      [`PATCH ${COHORT}`, { nameVi: 'Khóa thử (sửa)' }],
      [`POST ${COHORT}/requirement-groups`, { name: `${groupName} 2`, kind: 'elective' }],
      [`PATCH ${GROUP}`, { name: `${groupName} 3` }],
      [`PUT ${GROUP}/options`, { options: [] }],
      [`PUT ${COURSE}/prerequisites`, { prerequisites: [] }],
      [`DELETE ${COURSE}/prerequisites`, {}],
      [`PUT ${COURSE}/offering-terms`, { terms: [1] }],
      [`DELETE ${COURSE}/offering-terms`, {}],
      [`PUT ${COURSE}/registration-rule`, { earliest: { yearOfStudy: 4, number: 2 }, creditMinimum: null, isInternship: false, directlyAfter: null }],
      [`DELETE ${COURSE}/registration-rule`, {}],
      [`PUT ${GROUP}/courses/{courseCode}`, {}],
      [`DELETE ${GROUP}/courses/{courseCode}`, {}],
      [`DELETE ${GROUP}`, {}],
    ];
  });

  afterAll(async () => {
    if (db?.isInitialized) {
      const programs = [neighbourProgram, ownProgram].filter(Boolean);
      await db.query('DELETE FROM curriculums WHERE program_id = ANY($1)', [programs]);
      await db.query('DELETE FROM program_admin_grants WHERE program_id = ANY($1)', [programs]);
      await db.query('DELETE FROM programs WHERE id = ANY($1)', [programs]);
      await db.query('DELETE FROM courses WHERE code = $1', [course]);
      if (manager) await db.query('DELETE FROM global_admin_grants WHERE user_id = $1', [manager.userId]);
    }
    await app?.close();
  });

  it('has a request here for every cohort route of the contract', async () => {
    const { paths }: OpenAPIObject = (await as(owner).get('/api/docs-json').expect(200)).body;
    const routes = Object.entries(paths)
      .filter(([path]) => path.startsWith(COHORT))
      .flatMap(([path, item]) => METHODS.filter((method) => item[method]).map((method) => `${method.toUpperCase()} ${path}`));
    expect(requests.map(([route]) => route).sort()).toEqual(routes.sort());
  });

  it('refuses the administrator of another program who puts their own program in the path, and changes nothing', async () => {
    const before = await stored();
    const answers = await answersTo(neighbour, neighbourProgram);
    expect(answers).toEqual(requests.map(([route]) => [route, false, 'No such cohort in this program']));
    expect(await stored()).toEqual(before);
  });

  it("takes the same requests from the cohort's own administrator, so only the program refused them", async () => {
    expect(await answersTo(owner, ownProgram)).toEqual(requests.map(([route]) => [route, true, undefined]));
  });
});
