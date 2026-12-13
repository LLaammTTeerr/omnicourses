import { DataSource, type MigrationInterface, type QueryRunner } from 'typeorm';
import { describe, expect, it } from 'vitest';
import { migrate } from '../src/database/data-source.js';
import { privateSchema } from './support/schema.js';

class CreateKeptTable9999999990001 implements MigrationInterface {
  name = 'CreateKeptTable9999999990001';

  async up(q: QueryRunner): Promise<void> {
    await q.query(`CREATE TABLE "zz_kept" ("id" integer)`);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP TABLE "zz_kept"`);
  }
}

class FailOnItsSecondStatement9999999990002 implements MigrationInterface {
  name = 'FailOnItsSecondStatement9999999990002';

  async up(q: QueryRunner): Promise<void> {
    await q.query(`CREATE TABLE "zz_half_done" ("id" integer)`);
    await q.query(`CREATE TABLE "zz_half_done" ("id" integer)`);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP TABLE "zz_half_done"`);
  }
}

const SYNTHETIC_MIGRATIONS = [CreateKeptTable9999999990001, FailOnItsSecondStatement9999999990002];

describe('migrate (e2e)', () => {
  it('commits each migration on its own: one that fails leaves none of its statements and keeps the ones before it', async () => {
    const { dataSource, drop } = await privateSchema('migrate_e2e');
    const synthetic = new DataSource({ ...dataSource.options, migrations: SYNTHETIC_MIGRATIONS });
    try {
      await synthetic.initialize();
      await expect(migrate(synthetic)).rejects.toThrow('relation "zz_half_done" already exists');
      expect(await dataSource.query(`SELECT to_regclass('zz_kept') IS NOT NULL AS kept, to_regclass('zz_half_done') IS NOT NULL AS half_done`)).toEqual([{ kept: true, half_done: false }]);
      expect(await dataSource.query('SELECT name FROM migrations WHERE name = ANY($1)', [SYNTHETIC_MIGRATIONS.map((m) => m.name)])).toEqual([{ name: CreateKeptTable9999999990001.name }]);
    } finally {
      if (synthetic.isInitialized) await synthetic.destroy();
      await drop();
    }
  });
});
