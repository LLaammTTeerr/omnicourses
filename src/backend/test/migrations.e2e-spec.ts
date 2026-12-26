import { DataSource, type DataSourceOptions } from 'typeorm';
import { describe, expect, it } from 'vitest';
import { migrate } from '../src/database/data-source.js';
import { ClearAdvisorConsents1796600000000 } from '../src/database/migrations/1796600000000-clear-advisor-consents.js';
import { MIGRATIONS } from '../src/database/migrations/index.js';
import { bootApp } from './support/app.js';
import { definitionsOf, MIGRATIONS_TABLE, privateSchema, TABLE_DEFINITIONS } from './support/schema.js';

const DEFINITIONS = {
  ...TABLE_DEFINITIONS,
  tables: `SELECT table_name AS d FROM information_schema.tables WHERE table_schema = $1 AND table_name <> '${MIGRATIONS_TABLE}'`,
  views: `SELECT relname || ' ' || pg_get_viewdef(oid) AS d FROM pg_class WHERE relnamespace = $1::regnamespace AND relkind IN ('v', 'm')`,
  sequences: `SELECT sequence_name AS d FROM information_schema.sequences WHERE sequence_schema = $1 AND sequence_name <> '${MIGRATIONS_TABLE}_id_seq'`,
  types: `SELECT typname AS d FROM pg_type t WHERE t.typnamespace = $1::regnamespace AND t.typtype IN ('e', 'd', 'c')
    AND NOT EXISTS (SELECT 1 FROM pg_class c WHERE c.reltype = t.oid)`,
  functions: `SELECT pg_get_functiondef(oid) AS d FROM pg_proc WHERE pronamespace = $1::regnamespace`,
  triggers: `SELECT pg_get_triggerdef(g.oid) AS d FROM pg_trigger g JOIN pg_class c ON c.oid = g.tgrelid
    WHERE c.relnamespace = $1::regnamespace AND NOT g.tgisinternal`,
};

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
    const definitions = () => definitionsOf(dataSource, schema, DEFINITIONS);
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

  it('ask every student once more for the advisor consent, and keep what they answer after that', async () => {
    const { dataSource, drop } = await privateSchema('advisor_consent_again');
    const agree = (userId: string) => dataSource.query('INSERT INTO advisor_consents (user_id) VALUES ($1)', [userId]);
    const agreed = async () => ((await dataSource.query('SELECT user_id FROM advisor_consents')) as { user_id: string }[]).map((row) => row.user_id);
    try {
      const [{ id }] = (await dataSource.query(
        `INSERT INTO users (email, display_name, password_hash, consent_at) VALUES ('student@example.com', 'Synthetic Student', 'synthetic', now()) RETURNING id`,
      )) as [{ id: string }];
      for (let undone = MIGRATIONS.length; undone > MIGRATIONS.indexOf(ClearAdvisorConsents1796600000000); undone--) {
        await dataSource.undoLastMigration({ transaction: 'each' });
      }
      await agree(id);
      await migrate(dataSource);
      expect(await agreed()).toEqual([]);
      await agree(id);
      await migrate(dataSource);
      expect(await agreed()).toEqual([id]);
    } finally {
      await drop();
    }
  });
});
