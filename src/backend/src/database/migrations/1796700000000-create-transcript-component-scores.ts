import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateTranscriptComponentScores1796700000000 implements MigrationInterface {
  name = 'CreateTranscriptComponentScores1796700000000';

  async up(q: QueryRunner): Promise<void> {
    await q.query(`
      CREATE TABLE "transcript_component_scores" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "user_id" uuid NOT NULL,
        "course_code" varchar(20) NOT NULL,
        "term_year" smallint NOT NULL,
        "term_number" smallint NOT NULL,
        "name" varchar(40) NOT NULL,
        "weight" smallint NOT NULL,
        "score" numeric(4,2),
        "position" smallint NOT NULL,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "transcript_component_scores_pkey" PRIMARY KEY ("id"),
        CONSTRAINT "transcript_component_scores_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE CASCADE,
        CONSTRAINT "uq_transcript_component_scores_attempt_position" UNIQUE ("user_id", "course_code", "term_year", "term_number", "position"),
        CONSTRAINT "ck_transcript_component_scores_course_code" CHECK ("course_code" ~ '^[A-Z0-9]{2,20}$'),
        CONSTRAINT "ck_transcript_component_scores_term_year" CHECK ("term_year" BETWEEN 2000 AND 2100),
        CONSTRAINT "ck_transcript_component_scores_term_number" CHECK ("term_number" IN (1, 2, 3)),
        CONSTRAINT "ck_transcript_component_scores_weight" CHECK ("weight" BETWEEN 1 AND 100),
        CONSTRAINT "ck_transcript_component_scores_score" CHECK ("score" BETWEEN 0 AND 10),
        CONSTRAINT "ck_transcript_component_scores_position" CHECK ("position" >= 0)
      )`);
    await q.query(`CREATE INDEX "ix_transcript_component_scores_user_id" ON "transcript_component_scores" ("user_id")`);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP TABLE "transcript_component_scores"`);
  }
}
