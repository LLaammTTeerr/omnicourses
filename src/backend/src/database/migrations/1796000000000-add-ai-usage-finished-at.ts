import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddAiUsageFinishedAt1796000000000 implements MigrationInterface {
  name = 'AddAiUsageFinishedAt1796000000000';

  async up(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE "ai_usage" ADD COLUMN "finished_at" timestamptz`);
    await q.query(`UPDATE "ai_usage" SET "finished_at" = "created_at"`);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE "ai_usage" DROP COLUMN "finished_at"`);
  }
}
