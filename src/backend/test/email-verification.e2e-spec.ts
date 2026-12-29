import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { VERIFICATION_LINK_HOURS } from '../src/auth/email-verification.service.js';
import { EMAIL_LINK_LIMIT } from '../src/auth/rate-limits.js';
import { hashToken } from '../src/auth/tokens.js';
import { Clock } from '../src/config/clock.js';
import { DAY_MS, HOUR_MS } from '../src/config/time.js';
import { startSmtpServer, textOf, type FakeSmtpServer } from '../src/mail/testing/smtp-server.js';
import { bootApp } from './support/app.js';
import { signedInUser } from './support/users.js';

const SITE = 'https://omnicourse.example';
const LINK = new RegExp(`${SITE}/verify-email#([A-Za-z0-9_-]{43})`);
const START = Date.parse('2026-12-29T03:00:00Z');

describe('Email verification (e2e, ADR 0027)', () => {
  let app: INestApplication;
  let smtp: FakeSmtpServer;
  let now: number;
  const http = () => request(app.getHttpServer());

  beforeAll(async () => {
    smtp = await startSmtpServer();
    const settings = { SMTP_HOST: '127.0.0.1', SMTP_PORT: String(smtp.port), SMTP_SECURITY: 'none', SMTP_USER: '', SMTP_PASSWORD: '', MAIL_FROM: 'OmniCourse <no-reply@example.com>', CORS_ORIGIN: SITE };
    for (const [name, value] of Object.entries(settings)) vi.stubEnv(name, value);
    app = await bootApp((builder) => builder.overrideProvider(Clock).useValue({ now: () => new Date(now) }));
  });

  afterAll(async () => {
    await app?.close();
    await smtp?.close();
    vi.unstubAllEnvs();
  });

  beforeEach(() => {
    now = START;
  });
  afterEach(() => smtp.refuseRecipients(null));

  const mailsTo = (email: string) => smtp.mails.filter(({ to }) => to === email);
  async function newestToken(email: string, count: number): Promise<string> {
    await vi.waitFor(() => expect(mailsTo(email)).toHaveLength(count));
    return LINK.exec(textOf(mailsTo(email).at(-1)!))![1]!;
  }
  async function newStudent() {
    const student = await signedInUser(app);
    return { ...student, firstToken: await newestToken(student.email, 1) };
  }
  const confirm = (token: string) => http().post('/api/auth/email-verification/confirm').send({ token });
  const sendAgain = (token: string) => http().post('/api/auth/email-verification').set('Authorization', `Bearer ${token}`);
  const refresh = (token: string) => http().post('/api/auth/refresh').set('Authorization', `Bearer ${token}`).expect(200);

  it('mails a link at sign-up that verifies the email once, and then stops the offer', async () => {
    const { token, firstToken } = await newStudent();
    const before = await refresh(token);
    expect(before.body).toMatchObject({ emailVerificationOffered: true, user: { emailVerifiedAt: null } });

    await confirm(firstToken).expect(204);

    const after = await refresh(before.body.token);
    expect(after.body).toMatchObject({ emailVerificationOffered: false, user: { emailVerifiedAt: new Date(START).toISOString() } });
    expect((await confirm(firstToken).expect(400)).body.code).toBe('email_link_invalid');
    expect((await sendAgain(after.body.token).expect(409)).body.code).toBe('email_already_verified');
  });

  it('verifies once when the same link is confirmed twice at the same time', async () => {
    const { firstToken } = await newStudent();
    const answers = await Promise.all([confirm(firstToken), confirm(firstToken)]);
    expect(answers.map(({ status }) => status).sort()).toEqual([204, 400]);
  });

  it('stores only the hash of the link', async () => {
    const { userId, firstToken } = await newStudent();
    const rows = await app.get(DataSource).query('SELECT * FROM "email_links" WHERE "user_id" = $1', [userId]);
    expect(rows).toHaveLength(1);
    expect(rows[0].token_hash).toBe(hashToken(firstToken));
    expect(JSON.stringify(rows)).not.toContain(firstToken);
  });

  it('refuses an expired link, an unknown one and a malformed one', async () => {
    const { firstToken } = await newStudent();
    now = START + VERIFICATION_LINK_HOURS * HOUR_MS;
    expect((await confirm(firstToken).expect(400)).body.code).toBe('email_link_invalid');
    expect((await confirm('A'.repeat(43)).expect(400)).body.code).toBe('email_link_invalid');
    expect((await confirm('short').expect(400)).body.code).toBe('validation_failed');
  });

  it('replaces the earlier link when it sends a new one', async () => {
    const { token, email, firstToken } = await newStudent();
    now += EMAIL_LINK_LIMIT.cooldownMs;
    await sendAgain(token).expect(204);
    const second = await newestToken(email, 2);
    await confirm(firstToken).expect(400);
    await confirm(second).expect(204);
  });

  it('sends one email a minute and five a day to an account', async () => {
    const { token, email } = await newStudent();
    expect((await sendAgain(token).expect(429)).body.code).toBe('too_many_emails');
    for (let sent = 1; sent < EMAIL_LINK_LIMIT.perWindow; sent++) {
      now += EMAIL_LINK_LIMIT.cooldownMs;
      await sendAgain(token).expect(204);
    }
    now += EMAIL_LINK_LIMIT.cooldownMs;
    await sendAgain(token).expect(429);
    expect(mailsTo(email)).toHaveLength(EMAIL_LINK_LIMIT.perWindow);
    now = START + DAY_MS;
    await sendAgain(token).expect(204);
  });

  it('signs the student up when the mail service refuses, and answers 503 to a resend', async () => {
    smtp.refuseRecipients('550 no');
    const { token, email } = await signedInUser(app);
    now += EMAIL_LINK_LIMIT.cooldownMs;
    await sendAgain(token).expect(503);
    expect(mailsTo(email)).toEqual([]);
  });
});

describe('Email verification without a mail service (e2e, ADR 0027)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    vi.stubEnv('SMTP_HOST', '');
    app = await bootApp();
  });

  afterAll(async () => {
    await app?.close();
    vi.unstubAllEnvs();
  });

  it('offers nothing, stores no link and answers 503', async () => {
    const { token, userId } = await signedInUser(app);
    const http = () => request(app.getHttpServer());
    await http().post('/api/auth/email-verification').set('Authorization', `Bearer ${token}`).expect(503);
    const refreshed = await http().post('/api/auth/refresh').set('Authorization', `Bearer ${token}`).expect(200);
    expect(refreshed.body.emailVerificationOffered).toBe(false);
    expect(await app.get(DataSource).query('SELECT 1 FROM "email_links" WHERE "user_id" = $1', [userId])).toEqual([]);
  });
});
