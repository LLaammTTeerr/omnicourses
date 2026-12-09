import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddCurriculumsOffered1796300000000 implements MigrationInterface {
  name = 'AddCurriculumsOffered1796300000000';

  async up(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE "curriculums" ADD COLUMN "offered" boolean NOT NULL DEFAULT false`);
    await q.query(`
      UPDATE "curriculums" AS c
      SET "offered" = true
      FROM "programs" p
      WHERE p."id" = c."program_id" AND p."code" = 'APCS' AND c."cohort_year" IN (2024, 2025)
    `);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE "curriculums" DROP COLUMN "offered"`);
  }
}
