import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { INestApplication } from '@nestjs/common';
import { ThrottlerStorage } from '@nestjs/throttler';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { authed, grantGlobal, grantProgram, runSuffix } from './support/admin.js';
import { bootApp } from './support/app.js';
import { signedInUser } from './support/users.js';

interface Schema {
  $ref?: string;
  oneOf?: Schema[];
  allOf?: Schema[];
  type?: string | string[];
  properties?: Record<string, Schema>;
  items?: Schema;
  example?: unknown;
  enum?: unknown[];
}

type Method = 'post' | 'put' | 'patch' | 'delete';
type Operation = { requestBody?: { content: { 'application/json': { schema: Schema } } } };

const contract = JSON.parse(readFileSync(join(__dirname, '..', 'openapi.json'), 'utf8')) as {
  paths: Record<string, Record<Method, Operation>>;
  components: { schemas: Record<string, Schema> };
};

const ROUTES_WITH_A_BODY = Object.entries(contract.paths).flatMap(([path, operations]) =>
  Object.entries(operations).flatMap(([method, { requestBody }]) => (requestBody ? [{ method: method as Method, path, schema: requestBody.content['application/json'].schema }] : [])),
);

const BROKEN_VALUES: Record<string, unknown> = {
  'an object that cannot turn into a text or a number': { valueOf: 1, toString: 1 },
  'an empty object': {},
  'a list holding a list': [[]],
  'a list holding null': [null],
  null: null,
  'a NUL character': '\u0000',
  'half of a surrogate pair': '\ud800',
  'a number past every limit': 1e308,
};

const EXAMPLE_OF_TYPE: Record<string, unknown> = { string: 'x', integer: 1, number: 1, boolean: true };

function resolved(schema: Schema): Schema {
  const target = schema.$ref ? contract.components.schemas[schema.$ref.split('/').at(-1)!] : (schema.oneOf ?? schema.allOf)?.[0];
  return target ? resolved(target) : schema;
}

const objectOf = (properties: Record<string, Schema>): Record<string, unknown> => Object.fromEntries(Object.entries(properties).map(([name, property]) => [name, exampleOf(property)]));

function exampleOf(schema: Schema): unknown {
  const { properties, items, example, enum: values, type } = resolved(schema);
  if (properties) return objectOf(properties);
  if (items) return [exampleOf(items)];
  return example ?? values?.[0] ?? EXAMPLE_OF_TYPE[[type].flat()[0]!];
}

function withEachPartBroken(schema: Schema, broken: unknown, path = 'body'): { path: string; value: unknown }[] {
  const { properties = {}, items } = resolved(schema);
  const inItems = items ? withEachPartBroken(items, broken, `${path}[0]`).map((part) => ({ ...part, value: [part.value] })) : [];
  const whole = objectOf(properties);
  const inFields = Object.entries(properties).flatMap(([name, property]) => withEachPartBroken(property, broken, `${path}.${name}`).map((part) => ({ ...part, value: { ...whole, [name]: part.value } })));
  return [{ path, value: broken }, ...inItems, ...inFields];
}

const NEVER_LIMITED = { increment: async () => ({ totalHits: 0, timeToExpire: 0, isBlocked: false, timeToBlockExpire: 0 }) };

describe('A body with one broken part (e2e)', () => {
  let app: INestApplication;
  let token: string;
  let ids: Record<string, string>;

  beforeAll(async () => {
    app = await bootApp((builder) => builder.overrideProvider(ThrottlerStorage).useValue(NEVER_LIMITED));
    const db = app.get(DataSource);
    const user = await signedInUser(app);
    token = user.token;
    await grantGlobal(db, user.userId, 'access_manager', 'catalog_maintainer');
    const api = authed(() => app)(token);
    const create = async (path: string, body: object): Promise<{ id: string }> => (await api.post(`/api${path}`, body).expect(201)).body;
    const programCode = `ZZ${runSuffix()}`;
    const program = await create('/admin/programs', { code: programCode, nameVi: 'Chương trình thử' });
    await grantProgram(db, user.userId, program.id);
    const inProgram = `/admin/programs/${program.id}`;
    const cohort = await create(`${inProgram}/cohorts`, { cohortYear: 2030, code: `${programCode}30`, nameVi: 'Khóa thử', offered: true });
    const group = await create(`${inProgram}/cohorts/${cohort.id}/requirement-groups`, { name: 'Nhóm thử', kind: 'compulsory' });
    const event = await create(`${inProgram}/calendar-events`, { academicYear: 2030, kind: 'other', startsOn: '2030-10-01', title: 'Ngày thử' });
    const plan = await create('/plans', { name: 'Test plan', programCode, cohortYear: 2030 });
    await create('/admin/catalog/courses', { code: programCode, nameVi: 'Học phần thử', credits: 4 });
    await api.put(`/api${inProgram}/cohorts/${cohort.id}/requirement-groups/${group.id}/courses/${programCode}`).expect(204);
    ids = { programId: program.id, curriculumId: cohort.id, groupId: group.id, eventId: event.id, id: plan.id, courseCode: programCode, termYear: '2030', termNumber: '1' };
  });

  afterAll(async () => {
    await app?.close();
  });

  it.each(ROUTES_WITH_A_BODY)('never breaks $method $path', async ({ method, path, schema }) => {
    const url = path.replace(/\{(\w+)\}/g, (_, name: string) => ids[name] ?? expect.fail(`This spec has no id for {${name}}: create the thing in beforeAll.`));
    const crashes: string[] = [];
    const statuses = new Set<number>();
    for (const [kind, broken] of Object.entries(BROKEN_VALUES)) {
      for (const part of withEachPartBroken(schema, broken)) {
        const { status } = await request(app.getHttpServer())[method](url).set('Authorization', `Bearer ${token}`).set('Content-Type', 'application/json').send(JSON.stringify(part.value));
        statuses.add(status);
        if (status === 500) crashes.push(`${part.path}: ${kind}`);
      }
    }
    expect(crashes).toEqual([]);
    expect(statuses, 'the body was never looked at').toContain(400);
  });
});
