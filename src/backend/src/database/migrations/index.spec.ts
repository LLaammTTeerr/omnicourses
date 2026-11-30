import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import type { QueryRunner } from 'typeorm';
import { describe, expect, it, vi } from 'vitest';
import { HardenConstraintsAndIndexes1795600000000 } from './1795600000000-harden-constraints-and-indexes.js';
import { CreateSignInAttempts1795600000001 } from './1795600000001-create-sign-in-attempts.js';
import { MIGRATIONS } from './index.js';

const APPLIED_MIGRATION_SHA256: Readonly<Record<string, string>> = {
  '1761696000000-create-users-and-sessions.ts': 'b591b33835e08bb4c0b718c2a0393352376e93d2a9b00aa7daeaf9a92ca94846',
  '1792800000000-create-ai-usage.ts': '50993c9d8d035b980974a8106df3cf5322e20614380a377b01419952e6f3c2b8',
  '1792886400000-add-users-deletion-requested-at.ts': 'dcc247fdcd2bd3122a1ee14aca238f5cc3ffb4ad064e7247528c404224a3d45b',
  '1792912952302-create-curriculum-course-schema.ts': '648cefe1a605320f8d3f8ec5a9b5de9b8bd98017f3414a399606021353dfb483',
  '1793159431000-create-transcript-rows.ts': '94ed8d01ca2449dd57d0eb0cdcc326aab433db6c6a875bee1ed5f62baf41b2ca',
  '1793872582380-create-guides.ts': '0c36286660b038a7785588ffc30dddd6140ac2d1c36d0ed07ea4679645c0d532',
  '1794216390492-create-onboarding-answers.ts': '64597ffd6ba00b1033d6d226dcc4c11ddf82f6e46b3e5371d035ad690ec34e53',
  '1794218005469-create-plans.ts': 'f3f63287bd5bd0fb035e7da08d5aeb08b98a23c74910744c67f9ce69de24b2e2',
  '1794230000000-create-curriculum-admin.ts': '7d1808c88f5e0857fdbdcaa775485a154cb7bf88666a993c393f796e01c71105',
  '1794300000000-add-audit-rules-to-curriculum.ts': 'a0dcc2786ef78120a5be3658abad9e20d85ea5acb6b1598ceb387606a6bf8ec2',
  '1794500000000-create-academic-calendar.ts': '352404b511e1825ad84b70e651e2dcae29ef17cdda858082a577928fa56b8719',
  '1795564800000-create-plan-shares.ts': '40556287104bb1ecca719f63b5f6068b31070e39b45a841bd9c6ee2dabd697b1',
  '1795575059760-create-notifications.ts': 'c8b6b332dc34e1527f8c862330d6070297ec588056140d3dea86b7ba1da147a3',
  '1795600000000-harden-constraints-and-indexes.ts': '4eba648c1f087309aecb2c666b6d2883eb1e443546c68578d4645060332d443b',
  '1795600000001-create-sign-in-attempts.ts': '5d03dccb7019b0e621740e63f563ec0c17e903858aa42c1c22c64ddfc948901c',
  '1795700000000-add-users-student-id-and-class-name.ts': '583798bf5ad5c7fe811a8bbe6ef15d1f30befddb70dd6525c67700aa6afa0cd2',
  '1795800000000-add-sessions-previous-token-hash.ts': '6eb826918597583309d19c1bae03fd3f63fe12ce8bdaf76c4ba2e9573c88cc23',
};

const MIGRATION_FILE_PATTERN = /^\d{13}-.+\.ts$/;

describe('MIGRATIONS', () => {
  const timestamp = (name: string) => /(\d{13})$/.exec(name)?.[1];

  it('gives every migration a name that is its class name and ends in a timestamp', () => {
    for (const Migration of MIGRATIONS) {
      expect(timestamp(Migration.name), Migration.name).toBeDefined();
      expect(new Migration().name).toBe(Migration.name);
    }
  });

  it('gives every migration a timestamp of its own, since TypeORM would run two with one timestamp in list order without a warning', () => {
    const timestamps = MIGRATIONS.map((Migration) => timestamp(Migration.name));
    expect(timestamps.filter((t, i) => timestamps.indexOf(t) !== i)).toEqual([]);
  });

  it('lists every migration file in the folder', async () => {
    const files = readdirSync(__dirname).filter((name) => MIGRATION_FILE_PATTERN.test(name));
    for (const name of files) {
      const exported: unknown[] = Object.values(await import(`./${name}`));
      expect(MIGRATIONS.some((Migration) => exported.includes(Migration)), name).toBe(true);
    }
    expect(files).toHaveLength(MIGRATIONS.length);
  });
});

describe('applied migrations', () => {
  const migrationFiles = readdirSync(__dirname).filter((name) => MIGRATION_FILE_PATTERN.test(name));
  const sha256Of = (name: string) => createHash('sha256').update(readFileSync(`${__dirname}/${name}`)).digest('hex');

  it.each(migrationFiles)('%s has a pin, since a migration that may already have run is never edited: add a new migration instead, and a new migration adds its own pin', (name) => {
    expect(APPLIED_MIGRATION_SHA256, name).toHaveProperty([name]);
  });

  it.each(migrationFiles)('%s is the file that was pinned', (name) => {
    expect(sha256Of(name), name).toBe(APPLIED_MIGRATION_SHA256[name]);
  });

  it('pins no file that is gone', () => {
    expect(Object.keys(APPLIED_MIGRATION_SHA256).filter((name) => !migrationFiles.includes(name))).toEqual([]);
  });
});

describe('HardenConstraintsAndIndexes1795600000000', () => {
  it('hardens group rule FKs to ON DELETE RESTRICT with a BEFORE DELETE ON curriculums cleanup trigger, adds five indexes, and reverses cleanly', async () => {
    const upSql: string[] = [];
    const downSql: string[] = [];
    const migration = new HardenConstraintsAndIndexes1795600000000();

    await migration.up({ query: vi.fn(async (sql: string) => upSql.push(sql)) } as unknown as QueryRunner);
    await migration.down({ query: vi.fn(async (sql: string) => downSql.push(sql)) } as unknown as QueryRunner);

    const joinedUp = upSql.join('\n');
    expect(joinedUp).toContain('requirement_group_overflows_from_group_id_fkey');
    expect(joinedUp).toContain('requirement_group_overflows_to_group_id_fkey');
    expect(joinedUp).toContain('combined_minimum_groups_requirement_group_id_fkey');
    expect(joinedUp).toContain('ON DELETE RESTRICT');
    expect(joinedUp).toContain('trg_curriculums_delete_group_rules');
    expect(joinedUp).not.toContain('uq_curriculums_code');
    expect(joinedUp).not.toContain('sign_in_attempts');
    for (const indexName of [
      'idx_transcript_rows_course_code',
      'idx_plan_placements_course_code',
      'idx_onboarding_answers_program_code',
      'idx_academic_calendar_starts_on_kind',
      'idx_notifications_unread',
    ]) {
      expect(joinedUp).toContain(`CREATE INDEX IF NOT EXISTS "${indexName}"`);
      expect(downSql.join('\n')).toContain(`DROP INDEX IF EXISTS "${indexName}"`);
    }
    expect(downSql.join('\n')).toContain('DROP TRIGGER IF EXISTS "trg_curriculums_delete_group_rules"');
    expect(downSql.join('\n')).toContain('ON DELETE CASCADE');
  });
});

describe('CreateSignInAttempts1795600000001', () => {
  it('creates sign_in_attempts in a migration of its own after HardenConstraintsAndIndexes, so a database that already ran that one still gets the table', async () => {
    const upSql: string[] = [];
    const downSql: string[] = [];
    const migration = new CreateSignInAttempts1795600000001();

    await migration.up({ query: vi.fn(async (sql: string) => upSql.push(sql)) } as unknown as QueryRunner);
    await migration.down({ query: vi.fn(async (sql: string) => downSql.push(sql)) } as unknown as QueryRunner);

    const joinedUp = upSql.join('\n');
    expect(joinedUp).toContain('CREATE TABLE IF NOT EXISTS "sign_in_attempts"');
    expect(joinedUp).toContain('CREATE INDEX IF NOT EXISTS "idx_sign_in_attempts_key_time"');
    expect(joinedUp).toContain('CREATE INDEX IF NOT EXISTS "idx_sign_in_attempts_time"');
    expect(downSql.join('\n')).toContain('DROP TABLE IF EXISTS "sign_in_attempts"');
    expect(MIGRATIONS.indexOf(CreateSignInAttempts1795600000001)).toBe(
      MIGRATIONS.indexOf(HardenConstraintsAndIndexes1795600000000) + 1,
    );
  });
});
