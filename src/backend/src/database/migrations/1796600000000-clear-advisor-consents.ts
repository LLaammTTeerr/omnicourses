import { MigrationInterface, QueryRunner } from 'typeorm';

export class ClearAdvisorConsents1796600000000 implements MigrationInterface {
  name = 'ClearAdvisorConsents1796600000000';

  async up(q: QueryRunner): Promise<void> {
    await q.query(`DELETE FROM "advisor_consents"`);
  }

  async down(): Promise<void> {}
}
