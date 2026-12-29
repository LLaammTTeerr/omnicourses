import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { INestApplication } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { bootApp } from './support/app.js';

const NOTICE = readFileSync(join(__dirname, '../../frontend/src/privacy/messages.ts'), 'utf8');

const COLUMNS_BY_WORDS_OF_THE_NOTICE: Record<string, string[]> = {
  'Your account: email, display name, your student ID and class if you entered them, your password': [
    'users.email',
    'users.display_name',
    'users.student_id',
    'users.class_name',
    'users.password_hash',
  ],
  'when you agreed to the processing of your data': ['users.consent_at'],
  'when you confirmed your email address': ['users.email_verified_at'],
  'Email links: what the link is for, when we sent it, when it expires and how many we sent that day': [
    'email_links.purpose',
    'email_links.sent_at',
    'email_links.expires_at',
    'email_links.window_started_at',
    'email_links.sent_in_window',
  ],
  'when you asked to delete the account': ['users.deletion_requested_at', 'users.purge_after'],
  'Your onboarding answers: program, cohort, target graduation term, credits per term, internship term': [
    'onboarding_answers.program_code',
    'onboarding_answers.cohort_year',
    'onboarding_answers.target_graduation_term_year',
    'onboarding_answers.target_graduation_term_number',
    'onboarding_answers.credits_per_term',
    'onboarding_answers.internship_term_year',
    'onboarding_answers.internship_term_number',
    'onboarding_answers.no_internship_planned',
  ],
  'Your transcript: the rows you save (course code, name, credits, result, grade, term)': [
    'transcript_rows.course_code',
    'transcript_rows.course_name',
    'transcript_rows.credits',
    'transcript_rows.result',
    'transcript_rows.grade',
    'transcript_rows.term_year',
    'transcript_rows.term_number',
  ],
  'the component scores you enter for a course (name, weight, score)': [
    'transcript_component_scores.course_code',
    'transcript_component_scores.term_year',
    'transcript_component_scores.term_number',
    'transcript_component_scores.name',
    'transcript_component_scores.weight',
    'transcript_component_scores.score',
    'transcript_component_scores.position',
  ],
  'Your plans: each plan’s name and the courses you place in each term': [
    'plans.name',
    'plans.curriculum_id',
    'plan_placements.plan_id',
    'plan_placements.term_year',
    'plan_placements.term_number',
    'plan_placements.position',
    'plan_placements.course_code',
    'plan_placements.requirement_group_id',
    'plan_placements.slot_credits',
  ],
  'Your sessions: the browser and operating system of each device': ['sessions.user_agent'],
  'when it was last used': ['sessions.last_used_at'],
  'when the session expires': ['sessions.expires_at'],
  'passwords, session keys': ['sessions.token_hash', 'sessions.previous_token_hash', 'email_links.token_hash'],
  'for each AI call, the feature, the model, the number of tokens, how long it took and whether it worked': [
    'ai_usage.feature',
    'ai_usage.model',
    'ai_usage.input_tokens',
    'ai_usage.output_tokens',
    'ai_usage.latency_ms',
    'ai_usage.succeeded',
  ],
  'only when you consented': ['advisor_consents.consented_at'],
  'Share links: for each plan you share, its link and whether it shows your name and the checks that use your transcript': [
    'plan_shares.plan_id',
    'plan_shares.share_token',
    'plan_shares.show_name',
    'plan_shares.show_transcript_checks',
  ],
  'Notifications: each school date or transcript change the app told you about, and when you read it': [
    'notifications.kind',
    'notifications.calendar_event_id',
    'notifications.program_code',
    'notifications.academic_year',
    'notifications.term',
    'notifications.starts_on',
    'notifications.ends_on',
    'notifications.title',
    'notifications.title_en',
    'notifications.read_at',
  ],
  'Curriculum administration rights': ['global_admin_grants.permission', 'program_admin_grants.program_id'],
  'after a failed sign-in, a code made from the email and the time': ['sign_in_attempts.attempt_key', 'sign_in_attempts.attempted_at'],
  'which school dates you entered or changed and whom you gave rights': [
    'academic_calendar.created_by',
    'academic_calendar.updated_by',
    'global_admin_grants.granted_by',
    'program_admin_grants.granted_by',
  ],
  'with the times it was saved and changed': [
    'ai_usage.created_at',
    'ai_usage.finished_at',
    'global_admin_grants.granted_at',
    'notifications.created_at',
    'onboarding_answers.created_at',
    'onboarding_answers.finished_at',
    'onboarding_answers.updated_at',
    'plan_shares.created_at',
    'plans.created_at',
    'plans.updated_at',
    'program_admin_grants.granted_at',
    'sessions.created_at',
    'sessions.revoked_at',
    'sessions.rotated_at',
    'transcript_component_scores.created_at',
    'transcript_rows.created_at',
    'users.created_at',
    'users.updated_at',
  ],
};

const NEVER_WRITTEN = ['users.google_sub'];
const IDENTIFIERS = ['id', 'user_id'];
const TABLES_ABOUT_THE_SCHOOL = [
  'academic_calendar',
  'combined_minimum_groups',
  'combined_minimums',
  'course_offering_terms',
  'course_prerequisite_lists',
  'course_prerequisites',
  'course_registration_rules',
  'courses',
  'curriculums',
  'guide_texts',
  'guides',
  'migrations',
  'programs',
  'requirement_group_courses',
  'requirement_group_option_courses',
  'requirement_group_overflows',
  'requirement_groups',
];

const COLUMNS_ABOUT_A_PERSON = `
  SELECT cl.relname || '.' || a.attname AS "name"
  FROM pg_attribute a JOIN pg_class cl ON cl.oid = a.attrelid
  WHERE cl.relnamespace = current_schema()::regnamespace AND cl.relkind IN ('r', 'p') AND NOT cl.relispartition
    AND a.attnum > 0 AND NOT a.attisdropped AND a.attname <> ALL($1)
    AND (cl.relname <> ALL($2) OR EXISTS (
      SELECT 1 FROM pg_constraint c
      WHERE c.contype = 'f' AND c.conrelid = cl.oid AND c.confrelid = 'users'::regclass AND a.attnum = ANY(c.conkey)))`;

describe('Privacy notice against the database (e2e, ADR 0004)', () => {
  let app: INestApplication;
  let db: DataSource;

  beforeAll(async () => {
    app = await bootApp();
    db = app.get(DataSource);
  });

  afterAll(async () => {
    await app?.close();
  });

  it('has words for every column stored about a person', async () => {
    const stored = (await db.query<{ name: string }[]>(COLUMNS_ABOUT_A_PERSON, [IDENTIFIERS, TABLES_ABOUT_THE_SCHOOL])).map(({ name }) => name);

    expect([...Object.values(COLUMNS_BY_WORDS_OF_THE_NOTICE).flat(), ...NEVER_WRITTEN].sort()).toEqual(stored.sort());
  });

  it('contains those words', () => {
    expect(Object.keys(COLUMNS_BY_WORDS_OF_THE_NOTICE).filter((words) => !NOTICE.includes(words))).toEqual([]);
  });
});
