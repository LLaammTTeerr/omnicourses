import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateEmailLinks1796800000000 implements MigrationInterface {
  name = 'CreateEmailLinks1796800000000';

  async up(q: QueryRunner): Promise<void> {
    await q.query(`
      CREATE TABLE "email_links" (
        "user_id" uuid NOT NULL,
        "purpose" varchar(20) NOT NULL,
        "token_hash" char(64) NOT NULL,
        "expires_at" timestamptz NOT NULL,
        "sent_at" timestamptz NOT NULL,
        "window_started_at" timestamptz NOT NULL,
        "sent_in_window" smallint NOT NULL,
        CONSTRAINT "email_links_pkey" PRIMARY KEY ("user_id", "purpose"),
        CONSTRAINT "uq_email_links_token_hash" UNIQUE ("token_hash"),
        CONSTRAINT "email_links_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE CASCADE,
        CONSTRAINT "ck_email_links_purpose" CHECK ("purpose" IN ('verify_email'))
      )`);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP TABLE "email_links"`);
  }
}
