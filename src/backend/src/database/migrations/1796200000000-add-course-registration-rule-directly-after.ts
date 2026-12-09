import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddCourseRegistrationRuleDirectlyAfter1796200000000 implements MigrationInterface {
  name = 'AddCourseRegistrationRuleDirectlyAfter1796200000000';

  async up(q: QueryRunner): Promise<void> {
    await q.query(`
      ALTER TABLE "course_registration_rules"
        ADD COLUMN "directly_after_course_code" varchar(20),
        ADD CONSTRAINT "course_registration_rules_directly_after_course_code_fkey"
          FOREIGN KEY ("directly_after_course_code") REFERENCES "courses" ("code") ON DELETE RESTRICT,
        ADD CONSTRAINT "ck_course_registration_rules_directly_after_other_course" CHECK ("directly_after_course_code" <> "course_code")
    `);
    await q.query(`CREATE INDEX "ix_course_registration_rules_directly_after_course_code" ON "course_registration_rules" ("directly_after_course_code")`);
    await q.query(`
      UPDATE "course_registration_rules" AS r
      SET "directly_after_course_code" = 'CS469'
      FROM "curriculums" c
      JOIN "programs" p ON p."id" = c."program_id"
      WHERE r."curriculum_id" = c."id" AND p."code" = 'APCS' AND c."cohort_year" IN (2024, 2025) AND r."course_code" = 'CS470'
    `);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP INDEX "ix_course_registration_rules_directly_after_course_code"`);
    await q.query(`
      ALTER TABLE "course_registration_rules"
        DROP CONSTRAINT "ck_course_registration_rules_directly_after_other_course",
        DROP CONSTRAINT "course_registration_rules_directly_after_course_code_fkey",
        DROP COLUMN "directly_after_course_code"
    `);
  }
}
