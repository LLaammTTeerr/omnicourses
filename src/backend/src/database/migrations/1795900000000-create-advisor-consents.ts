import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateAdvisorConsents1795900000000 implements MigrationInterface {
  name = 'CreateAdvisorConsents1795900000000';

  async up(q: QueryRunner): Promise<void> {
    await q.query(`
      CREATE TABLE "advisor_consents" (
        "user_id" uuid PRIMARY KEY REFERENCES "users" ("id") ON DELETE CASCADE,
        "consented_at" timestamptz NOT NULL DEFAULT now()
      )`);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP TABLE "advisor_consents"`);
  }
}
