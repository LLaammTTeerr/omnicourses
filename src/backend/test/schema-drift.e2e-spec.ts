import { INestApplication } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { bootApp } from './support/app.js';
import { entitySchema } from './support/schema.js';

const MIGRATIONS_TABLE = 'migrations';

const CATALOG = `
  SELECT format('constraint %s %s %s', c.relname, k.conname, pg_get_constraintdef(k.oid)) AS line
    FROM pg_constraint k JOIN pg_class c ON c.oid = k.conrelid JOIN pg_namespace n ON n.oid = c.relnamespace
   WHERE n.nspname = $1 AND c.relname <> $2
  UNION ALL
  SELECT format('index %s %s', c.relname, replace(pg_get_indexdef(i.indexrelid), n.nspname || '.', ''))
    FROM pg_index i JOIN pg_class c ON c.oid = i.indrelid JOIN pg_namespace n ON n.oid = c.relnamespace
   WHERE n.nspname = $1 AND c.relname <> $2
  UNION ALL
  SELECT format('column %s.%s %s(%s,%s,%s) nullable=%s default=%s', table_name, column_name, udt_name,
                character_maximum_length, numeric_precision, numeric_scale, is_nullable, column_default)
    FROM information_schema.columns
   WHERE table_schema = $1 AND table_name <> $2
  ORDER BY line`;

async function catalog(dataSource: DataSource, schema: string): Promise<string[]> {
  const rows: { line: string }[] = await dataSource.query(CATALOG, [schema, MIGRATIONS_TABLE]);
  return rows.map((row) => row.line);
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
