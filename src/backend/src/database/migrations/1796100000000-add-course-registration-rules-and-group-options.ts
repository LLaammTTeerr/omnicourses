import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddCourseRegistrationRulesAndGroupOptions1796100000000 implements MigrationInterface {
  name = 'AddCourseRegistrationRulesAndGroupOptions1796100000000';

  async up(q: QueryRunner): Promise<void> {
    await q.query(`
      CREATE TABLE "requirement_group_option_courses" (
        "requirement_group_id" uuid NOT NULL,
        "option_number" smallint NOT NULL,
        "course_code" varchar(20) NOT NULL,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "requirement_group_option_courses_pkey" PRIMARY KEY ("requirement_group_id", "option_number", "course_code"),
        CONSTRAINT "ck_requirement_group_option_courses_option_number" CHECK ("option_number" >= 1),
        CONSTRAINT "requirement_group_option_courses_requirement_group_id_fkey"
          FOREIGN KEY ("requirement_group_id") REFERENCES "requirement_groups" ("id") ON DELETE CASCADE,
        CONSTRAINT "requirement_group_option_courses_link_fkey"
          FOREIGN KEY ("requirement_group_id", "course_code") REFERENCES "requirement_group_courses" ("requirement_group_id", "course_code")
      )
    `);
    await q.query(`CREATE INDEX "ix_requirement_group_option_courses_link" ON "requirement_group_option_courses" ("requirement_group_id", "course_code")`);
    await q.query(`CREATE INDEX "ix_requirement_group_option_courses_course_code" ON "requirement_group_option_courses" ("course_code")`);
    await q.query(`
      CREATE TABLE "course_registration_rules" (
        "curriculum_id" uuid NOT NULL,
        "course_code" varchar(20) NOT NULL,
        "earliest_year_of_study" smallint,
        "earliest_term_number" smallint,
        "accumulated_credits_min" integer,
        "credits_min_from_year" smallint,
        "credits_min_from_term_number" smallint,
        "is_internship" boolean NOT NULL DEFAULT false,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "course_registration_rules_pkey" PRIMARY KEY ("curriculum_id", "course_code"),
        CONSTRAINT "course_registration_rules_curriculum_id_fkey" FOREIGN KEY ("curriculum_id") REFERENCES "curriculums" ("id") ON DELETE CASCADE,
        CONSTRAINT "course_registration_rules_course_code_fkey" FOREIGN KEY ("course_code") REFERENCES "courses" ("code") ON DELETE RESTRICT,
        CONSTRAINT "ck_course_registration_rules_earliest_pair" CHECK (("earliest_year_of_study" IS NULL) = ("earliest_term_number" IS NULL)),
        CONSTRAINT "ck_course_registration_rules_earliest_year" CHECK ("earliest_year_of_study" >= 1),
        CONSTRAINT "ck_course_registration_rules_earliest_term_number" CHECK ("earliest_term_number" IN (1, 2, 3)),
        CONSTRAINT "ck_course_registration_rules_credits_triple" CHECK (
          ("accumulated_credits_min" IS NULL) = ("credits_min_from_year" IS NULL)
          AND ("accumulated_credits_min" IS NULL) = ("credits_min_from_term_number" IS NULL)
        ),
        CONSTRAINT "ck_course_registration_rules_credits_min" CHECK ("accumulated_credits_min" > 0),
        CONSTRAINT "ck_course_registration_rules_credits_from_year" CHECK ("credits_min_from_year" BETWEEN 2000 AND 2100),
        CONSTRAINT "ck_course_registration_rules_credits_from_term_number" CHECK ("credits_min_from_term_number" IN (1, 2, 3))
      )
    `);
    await q.query(`CREATE INDEX "ix_course_registration_rules_course_code" ON "course_registration_rules" ("course_code")`);
    await q.query(`CREATE UNIQUE INDEX "ux_course_registration_rules_one_internship" ON "course_registration_rules" ("curriculum_id") WHERE "is_internship"`);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP TABLE "course_registration_rules"`);
    await q.query(`DROP TABLE "requirement_group_option_courses"`);
  }
}
