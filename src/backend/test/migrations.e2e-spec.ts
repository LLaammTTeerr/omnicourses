import { DataSource, type DataSourceOptions } from 'typeorm';
import { describe, expect, it } from 'vitest';
import { migrate } from '../src/database/data-source.js';
import { MIGRATIONS } from '../src/database/migrations/index.js';
import { bootApp } from './support/app.js';
import { privateSchema } from './support/schema.js';

const DEFINITIONS = {
  tables: `SELECT table_name AS d FROM information_schema.tables WHERE table_schema = $1 AND table_name <> 'migrations'`,
  views: `SELECT table_name AS d FROM information_schema.views WHERE table_schema = $1`,
  columns: `SELECT table_name || '.' || column_name || ' ' || data_type || ' ' || is_nullable || ' ' || coalesce(column_default, '') AS d
    FROM information_schema.columns WHERE table_schema = $1 AND table_name <> 'migrations'`,
  constraints: `SELECT conrelid::regclass || ' ' || conname || ' ' || pg_get_constraintdef(c.oid) AS d
    FROM pg_constraint c JOIN pg_class t ON t.oid = c.conrelid WHERE t.relnamespace = $1::regnamespace AND t.relname <> 'migrations'`,
  indexes: `SELECT indexdef AS d FROM pg_indexes WHERE schemaname = $1 AND tablename <> 'migrations'`,
  sequences: `SELECT sequence_name AS d FROM information_schema.sequences WHERE sequence_schema = $1 AND sequence_name <> 'migrations_id_seq'`,
  types: `SELECT typname AS d FROM pg_type t WHERE t.typnamespace = $1::regnamespace AND t.typtype IN ('e', 'd', 'c')
    AND NOT EXISTS (SELECT 1 FROM pg_class c WHERE c.reltype = t.oid)`,
  functions: `SELECT proname || '(' || pg_get_function_identity_arguments(oid) || ')' AS d FROM pg_proc WHERE pronamespace = $1::regnamespace`,
  triggers: `SELECT tgrelid::regclass || ' ' || tgname AS d FROM pg_trigger g JOIN pg_class c ON c.oid = g.tgrelid
    WHERE c.relnamespace = $1::regnamespace AND NOT g.tgisinternal`,
};

async function definitionsOf(dataSource: DataSource, schema: string): Promise<Record<string, string[]>> {
  const definitions: Record<string, string[]> = {};
  for (const [kind, sql] of Object.entries(DEFINITIONS)) definitions[kind] = ((await dataSource.query(sql, [schema])) as { d: string }[]).map((row) => row.d).sort();
  return definitions;
}

const NOTHING = Object.fromEntries(Object.keys(DEFINITIONS).map((kind) => [kind, []]));

describe('Migrations (e2e)', () => {
  it('alone change the schema: booting the app creates no extension', async () => {
    const booted = await bootApp();
    try {
      const db = booted.get(DataSource);
      const extensions = async () => ((await db.query('SELECT extname FROM pg_extension ORDER BY extname')) as { extname: string }[]).map((row) => row.extname);
      await db.query('DROP EXTENSION IF EXISTS "uuid-ossp"');
      const before = await extensions();
      await (await bootApp()).close();
      expect(await extensions()).toEqual(before);
    } finally {
      await booted.close();
    }
  });

  it('undo each migration back to exactly the definitions it was applied to', async () => {
    const { schema, dataSource, drop } = await privateSchema('migration_round_trip');
    const definitions = () => definitionsOf(dataSource, schema);
    const undo = () => dataSource.undoLastMigration({ transaction: 'each' });
    const applyFirst = async (count: number) => {
      const first = new DataSource({ ...dataSource.options, migrations: MIGRATIONS.slice(0, count) } as DataSourceOptions);
      await first.initialize();
      await migrate(first).finally(() => first.destroy());
    };
    try {
      const applied = await definitions();
      for (let undone = 0; undone < MIGRATIONS.length; undone++) await undo();
      expect(await dataSource.query('SELECT name FROM migrations')).toEqual([]);
      expect(await definitions()).toEqual(NOTHING);
      const before = [await definitions()];
      for (let count = 1; count <= MIGRATIONS.length; count++) {
        await applyFirst(count);
        before.push(await definitions());
      }
      expect(before[MIGRATIONS.length]).toEqual(applied);
      for (let count = MIGRATIONS.length; count > 0; count--) {
        await undo();
        expect(await definitions(), MIGRATIONS[count - 1]?.name).toEqual(before[count - 1]);
      }
    } finally {
      await drop();
    }
  });
});
