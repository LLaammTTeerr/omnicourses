import { INestApplication } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { bootApp } from './support/app.js';
import { definitionsOf, entitySchema, TABLE_DEFINITIONS } from './support/schema.js';

async function catalog(dataSource: DataSource, schema: string): Promise<string[]> {
  return Object.values(await definitionsOf(dataSource, schema, TABLE_DEFINITIONS)).flat();
}

function missingFrom(expected: string[], actual: string[]): string[] {
  const present = new Set(expected);
  return actual.filter((line) => !present.has(line));
}

async function currentSchema(dataSource: DataSource): Promise<string> {
  const [{ schema }]: [{ schema: string }] = await dataSource.query('SELECT current_schema() AS schema');
  return schema;
}

describe('Entities against migrations (e2e)', () => {
  let app: INestApplication;
  let db: DataSource;
  let declared: Awaited<ReturnType<typeof entitySchema>>;

  beforeAll(async () => {
    app = await bootApp();
    db = app.get(DataSource);
    declared = await entitySchema('drift_e2e', db.options.entities!);
  });

  afterAll(async () => {
    await declared?.drop();
    await app?.close();
  });

  it('maps every table exactly as its migration creates it', async () => {
    const { upQueries } = await db.driver.createSchemaBuilder().log();
    expect(upQueries.map((q) => q.query)).toEqual([]);
  });

  it('writes every constraint, index and column exactly as the entities declare it', async () => {
    const migrated = await catalog(db, await currentSchema(db));
    const entities = await catalog(declared.dataSource, declared.schema);
    expect({ onlyMigrated: missingFrom(entities, migrated), onlyDeclared: missingFrom(migrated, entities) }).toEqual({ onlyMigrated: [], onlyDeclared: [] });
  });
});
