import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddSessionLastUsedAt1796500000000 implements MigrationInterface {
  name = 'AddSessionLastUsedAt1796500000000';

  async up(q: QueryRunner): Promise<void> {
    await q.query('ALTER TABLE "sessions" ADD COLUMN "last_used_at" timestamptz');
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query('ALTER TABLE "sessions" DROP COLUMN "last_used_at"');
  }
}
