import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { findUserTables, isSecretColumn } from '../src/account/account-export.js';
import { AccountPurgeService } from '../src/account/account-purge.service.js';
import { AccountLockout } from '../src/auth/account-lockout.js';
import { AuthService } from '../src/auth/auth.service.js';
import { DAY_MS } from '../src/config/time.js';
import { bootApp } from './support/app.js';
import { backendPid, waitUntilConnectionsQueuedBehind } from './support/locks.js';
import { PASSWORD as password, signedInUser, storedUser } from './support/users.js';
import { ownedButNotExported, purgeBlockers, wrongDeleteRuleToUsers } from './user-table-rules.js';

function allKeys(value: unknown): string[] {
  if (Array.isArray(value)) return value.flatMap(allKeys);
  if (value && typeof value === 'object') return Object.entries(value).flatMap(([k, v]) => [k, ...allKeys(v)]);
  return [];
}

describe('Account export and deletion against PostgreSQL (e2e)', () => {
  let app: INestApplication;
  let db: DataSource;
  let token: string;
  let userId: string;
  let email: string;
  const http = () => request(app.getHttpServer());

  beforeAll(async () => {
    app = await bootApp();
    db = app.get(DataSource);
    ({ token, userId, email } = await signedInUser(app));
  });

  afterAll(async () => {
    await app?.close();
  });

  it('every user_id key to users cascades, and every other key sets null (AGENTS.md rule)', async () => {
    expect(await wrongDeleteRuleToUsers(db)).toEqual([]);
  });

  it('nothing blocks the purge and every table it deletes from is exported', async () => {
    expect(await purgeBlockers(db)).toEqual([]);
    expect(await ownedButNotExported(db)).toEqual([]);
  });

  it('the schema rules catch a grandchild table, a key not named user_id, a composite key, a self-reference, a wrong ON DELETE and CASCADE on viewer_id, and accept SET NULL on reviewed_by', async () => {
    const qr = db.createQueryRunner();
    await qr.startTransaction();
    try {
      await qr.query(`CREATE TABLE zz_plans (id uuid PRIMARY KEY, user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE)`);
      await qr.query(`CREATE TABLE zz_plan_notes (plan_id uuid REFERENCES zz_plans(id))`);
      await qr.query(`CREATE TABLE zz_plan_items (plan_id uuid REFERENCES zz_plans(id) ON DELETE CASCADE)`);
      await qr.query(`CREATE TABLE zz_owned_by (owner_id uuid REFERENCES users(id) ON DELETE CASCADE)`);
      await qr.query(`CREATE UNIQUE INDEX zz_users_id_email ON users (id, email)`);
      await qr.query(`CREATE TABLE zz_pairs (user_id uuid, email varchar(254), FOREIGN KEY (user_id, email) REFERENCES users(id, email))`);
      await qr.query(`ALTER TABLE users ADD COLUMN zz_invited_by uuid REFERENCES users(id)`);
      await qr.query(`CREATE TABLE zz_reviews (user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE, reviewed_by uuid REFERENCES users(id) ON DELETE SET NULL)`);
      await qr.query(`CREATE TABLE zz_audits (actor_id uuid REFERENCES users(id))`);
      await qr.query(`CREATE TABLE zz_half (user_id uuid REFERENCES users(id) ON DELETE SET NULL)`);
      await qr.query(`CREATE TABLE zz_signoffs (signed_by uuid NOT NULL REFERENCES users(id) ON DELETE SET NULL)`);
      await qr.query(`CREATE TABLE zz_shares (user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE, viewer_id uuid REFERENCES users(id) ON DELETE CASCADE)`);
      expect(await wrongDeleteRuleToUsers(qr)).toEqual([
        'users.users_zz_invited_by_fkey',
        'zz_audits.zz_audits_actor_id_fkey',
        'zz_half.zz_half_user_id_fkey',
        'zz_owned_by.zz_owned_by_owner_id_fkey',
        'zz_pairs.zz_pairs_user_id_email_fkey',
        'zz_shares.zz_shares_viewer_id_fkey',
      ]);
      expect(await purgeBlockers(qr)).toEqual([
        'users.users_zz_invited_by_fkey',
        'zz_audits.zz_audits_actor_id_fkey',
        'zz_pairs.zz_pairs_user_id_email_fkey',
        'zz_plan_notes.zz_plan_notes_plan_id_fkey',
        'zz_signoffs.zz_signoffs_signed_by_fkey',
      ]);
      expect(await ownedButNotExported(qr)).toEqual(['zz_owned_by', 'zz_plan_items']);
    } finally {
      await qr.rollbackTransaction();
      await qr.release();
    }
  });

  it('a key from users to itself must set null, even one named user_id, so a purge never deletes another account', async () => {
    const qr = db.createQueryRunner();
    await qr.startTransaction();
    try {
      await qr.query(`ALTER TABLE users ADD COLUMN zz_sponsor_id uuid REFERENCES users(id) ON DELETE CASCADE`);
      await qr.query(`ALTER TABLE users ADD COLUMN user_id uuid REFERENCES users(id) ON DELETE CASCADE`);
      await qr.query(`ALTER TABLE users ADD COLUMN zz_invited_by uuid REFERENCES users(id)`);
      await qr.query(`ALTER TABLE users ADD COLUMN zz_referrer_id uuid REFERENCES users(id) ON DELETE SET NULL`);
      expect(await wrongDeleteRuleToUsers(qr)).toEqual(['users.users_user_id_fkey', 'users.users_zz_invited_by_fkey', 'users.users_zz_sponsor_id_fkey']);
    } finally {
      await qr.rollbackTransaction();
      await qr.release();
    }
  });

  it('finds each user table once, and only keys that point at users.id', async () => {
    const qr = db.createQueryRunner();
    await qr.startTransaction();
    try {
      await qr.query(`CREATE TABLE zz_parted (user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE, term smallint NOT NULL) PARTITION BY LIST (term)`);
      await qr.query(`CREATE TABLE zz_parted_1 PARTITION OF zz_parted FOR VALUES IN (1)`);
      await qr.query(`CREATE TABLE zz_by_email (email varchar(254) REFERENCES users(email) ON DELETE CASCADE)`);
      await qr.query(`ALTER TABLE users ADD COLUMN zz_invited_by uuid REFERENCES users(id) ON DELETE SET NULL`);
      const found = (await findUserTables(qr)).map((t) => t.table).filter((name) => name.includes('zz_'));
      expect(found).toEqual(['zz_parted']);
    } finally {
      await qr.rollbackTransaction();
      await qr.release();
    }
  });

  it('exports the account with every user table and no secret column', async () => {
    const response = await http().get('/api/users/me/export').set('Authorization', `Bearer ${token}`).expect(200);
    expect(response.headers['content-disposition']).toContain('attachment');
    expect(response.body.user).toMatchObject({ id: userId, email, display_name: 'Test Student' });
    expect(response.body.tables.sessions).toHaveLength(1);
    for (const t of await findUserTables(db)) expect(response.body.tables).toHaveProperty(t.table);
    const [{ password_hash }] = await db.query('SELECT password_hash FROM users WHERE id = $1', [userId]);
    const [{ token_hash }] = await db.query('SELECT token_hash FROM sessions WHERE user_id = $1', [userId]);
    const body = JSON.stringify(response.body);
    expect(body).not.toContain(password_hash);
    expect(body).not.toContain(token_hash);
    for (const key of ['password_hash', 'google_sub', 'token_hash']) expect(allKeys(response.body)).not.toContain(key);
  });

  it('exports a date column as the date it holds, whatever the time zone of the server', async () => {
    const event = randomUUID();
    await db.query(
      `INSERT INTO notifications (user_id, kind, calendar_event_id, program_code, academic_year, starts_on, ends_on, title)
       VALUES ($1, 'term_start', $2, 'SYNTH', 2026, '2026-11-25', '2026-12-31', 'Synthetic term start')`,
      [userId, event],
    );
    try {
      const response = await http().get('/api/users/me/export').set('Authorization', `Bearer ${token}`).expect(200);
      const row = (response.body.tables.notifications as { calendar_event_id: string }[]).find((n) => n.calendar_event_id === event);
      expect(row).toMatchObject({ starts_on: '2026-11-25', ends_on: '2026-12-31' });
    } finally {
      await db.query('DELETE FROM notifications WHERE calendar_event_id = $1', [event]);
    }
  });

  it('exports only the rows the student owns (user_id), not rows that merely reference them', async () => {
    const other = { id: await storedUser(app) };
    await db.query(`CREATE TABLE zz_shares (
      user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      viewer_id uuid REFERENCES users(id) ON DELETE SET NULL,
      note text NOT NULL)`);
    try {
      await db.query(`INSERT INTO zz_shares VALUES ($1, $2, 'mine'), ($2, $1, 'theirs')`, [userId, other.id]);
      const response = await http().get('/api/users/me/export').set('Authorization', `Bearer ${token}`).expect(200);
      expect(response.body.tables.zz_shares).toEqual([{ user_id: userId, viewer_id: other.id, note: 'mine' }]);
    } finally {
      await db.query('DROP TABLE zz_shares');
      await db.query('DELETE FROM users WHERE id = $1', [other.id]);
    }
  });

  it('every exported column that looks like a credential is dropped or known to be data', async () => {
    const looksSecret = /(^|_)(hash|token|secret|key|password|sub|salt|seed)(e?s)?(_|$)/;
    const known = ['ai_usage.input_tokens', 'ai_usage.output_tokens'];
    const columns: { table: string; column: string }[] = await db.query(`
      SELECT DISTINCT cl.relname AS "table", a.attname AS "column"
      FROM pg_attribute a JOIN pg_class cl ON cl.oid = a.attrelid
      WHERE a.attnum > 0 AND NOT a.attisdropped
        AND (cl.oid = 'users'::regclass OR cl.oid IN (SELECT conrelid FROM pg_constraint WHERE contype = 'f' AND confrelid = 'users'::regclass))`);
    const unflagged = columns
      .filter(({ column }) => looksSecret.test(column.replace(/([a-z0-9])([A-Z])/g, '$1_$2').toLowerCase()))
      .filter(({ column }) => !isSecretColumn(column))
      .map(({ table, column }) => `${table}.${column}`)
      .filter((name) => !known.includes(name));
    expect(unflagged).toEqual([]);
  });

  it('refuses deletion with a wrong password with 403, keeping the session', async () => {
    const refused = await http().delete('/api/users/me').set('Authorization', `Bearer ${token}`).send({ password: 'wrong password!' }).expect(403);
    expect(refused.body).toEqual({ statusCode: 403, code: 'wrong_password', message: 'Wrong password' });
    await http().get('/api/users/me').set('Authorization', `Bearer ${token}`).expect(200);
  });

  it('schedules nothing when revoking the sessions fails, so the 500 is not a hidden deletion', async () => {
    const revoke = vi.spyOn(app.get(AuthService), 'revokeAllWithin').mockRejectedValueOnce(new Error('db down'));
    try {
      await http().delete('/api/users/me').set('Authorization', `Bearer ${token}`).send({ password }).expect(500);
    } finally {
      revoke.mockRestore();
    }
    const [row] = await db.query('SELECT deletion_requested_at, purge_after FROM users WHERE id = $1', [userId]);
    expect(row).toEqual({ deletion_requested_at: null, purge_after: null });
    await http().get('/api/users/me').set('Authorization', `Bearer ${token}`).expect(200);
  });

  it('schedules deletion, signs out everywhere, and a sign-in within the grace period restores the account', async () => {
    const response = await http().delete('/api/users/me').set('Authorization', `Bearer ${token}`).send({ password }).expect(202);
    expect(new Date(response.body.purgeAfter).getTime()).toBeGreaterThan(Date.now() + 29 * DAY_MS);
    await http().get('/api/users/me').set('Authorization', `Bearer ${token}`).expect(401);

    const signIn = await http().post('/api/auth/sign-in').send({ email, password }).expect(200);
    expect(signIn.body.accountRestored).toBe(true);
    token = signIn.body.token;
    const [row] = await db.query('SELECT deletion_requested_at FROM users WHERE id = $1', [userId]);
    expect(row.deletion_requested_at).toBeNull();
  });

  it('a sign-in that a deletion request overtakes leaves no session that cancelling the deletion revives', async () => {
    const racer = await signedInUser(app);
    const lockout = app.get(AccountLockout, { strict: false });
    const clear = lockout.clear.bind(lockout);
    vi.spyOn(lockout, 'clear').mockImplementationOnce(async (key) => {
      await clear(key);
      await http().delete('/api/users/me').set('Authorization', `Bearer ${racer.token}`).send({ password }).expect(202);
    });
    let raced: request.Response;
    try {
      raced = await http().post('/api/auth/sign-in').send({ email: racer.email, password });
    } finally {
      vi.restoreAllMocks();
    }
    expect(raced.status).toBe(401);

    const restored = await http().post('/api/auth/sign-in').send({ email: racer.email, password }).expect(200);
    expect(restored.body.accountRestored).toBe(true);
    expect(await db.query('SELECT 1 FROM sessions WHERE user_id = $1 AND revoked_at IS NULL', [racer.userId])).toHaveLength(1);
  });

  it('a deletion request waits for a sign-in storing its session, then revokes that session too (ADR 0004)', async () => {
    const racer = await signedInUser(app);
    const signingIn = db.createQueryRunner();
    await signingIn.connect();
    try {
      await signingIn.startTransaction();
      await signingIn.query('SELECT 1 FROM users WHERE id = $1 AND deletion_requested_at IS NULL FOR KEY SHARE', [racer.userId]);
      const [{ id }] = await signingIn.query(
        `INSERT INTO sessions (user_id, token_hash, created_at, expires_at)
         VALUES ($1, encode(sha256(gen_random_uuid()::text::bytea), 'hex'), now(), now() + interval '1 day') RETURNING id`,
        [racer.userId],
      );
      const deleting = http().delete('/api/users/me').set('Authorization', `Bearer ${racer.token}`).send({ password }).then((response) => response.status);
      await waitUntilConnectionsQueuedBehind(db, await backendPid(signingIn));
      await signingIn.commitTransaction();
      expect(await deleting).toBe(202);
      expect(await db.query('SELECT 1 FROM sessions WHERE id = $1 AND revoked_at IS NULL', [id])).toEqual([]);
    } finally {
      if (signingIn.isTransactionActive) await signingIn.rollbackTransaction();
      await signingIn.release();
    }
  });

  it('a sign-in that waits for a deletion request to commit is refused and stores no session (ADR 0004)', async () => {
    const racer = await signedInUser(app);
    const deleting = db.createQueryRunner();
    await deleting.connect();
    try {
      await deleting.startTransaction();
      await deleting.query('SELECT 1 FROM users WHERE id = $1 FOR UPDATE', [racer.userId]);
      await deleting.query(`UPDATE users SET deletion_requested_at = now(), purge_after = now() + interval '30 days' WHERE id = $1`, [racer.userId]);
      await deleting.query('UPDATE sessions SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL', [racer.userId]);
      const signingIn = http().post('/api/auth/sign-in').send({ email: racer.email, password }).then((response) => response.status);
      await waitUntilConnectionsQueuedBehind(db, await backendPid(deleting));
      await deleting.commitTransaction();
      expect(await signingIn).toBe(401);
      expect(await db.query('SELECT 1 FROM sessions WHERE user_id = $1 AND revoked_at IS NULL', [racer.userId])).toEqual([]);
    } finally {
      if (deleting.isTransactionActive) await deleting.rollbackTransaction();
      await deleting.release();
    }
  });

  it('two concurrent sign-ins to an account pending deletion both succeed', async () => {
    await http().delete('/api/users/me').set('Authorization', `Bearer ${token}`).send({ password }).expect(202);
    const [first, second] = await Promise.all([
      http().post('/api/auth/sign-in').send({ email, password }),
      http().post('/api/auth/sign-in').send({ email, password }),
    ]);
    expect([first.status, second.status]).toEqual([200, 200]);
    expect(first.body.token).toEqual(expect.any(String));
    expect(second.body.token).toEqual(expect.any(String));
    token = first.body.token;
    const [row] = await db.query('SELECT deletion_requested_at, purge_after FROM users WHERE id = $1', [userId]);
    expect(row).toEqual({ deletion_requested_at: null, purge_after: null });
  });

  it('refuses a sign-in once the stored deadline has passed, even before the purge runs', async () => {
    await http().delete('/api/users/me').set('Authorization', `Bearer ${token}`).send({ password }).expect(202);
    await db.query(`UPDATE users SET purge_after = now() - interval '1 minute' WHERE id = $1`, [userId]);
    const unknown = await http().post('/api/auth/sign-in').send({ email: `nobody-${randomUUID()}@example.com`, password }).expect(401);
    const afterDeadline = await http().post('/api/auth/sign-in').send({ email, password }).expect(401);
    expect(afterDeadline.body).toEqual(unknown.body);
    expect(afterDeadline.body.message).toBe('Invalid email or password');
    const [row] = await db.query('SELECT deletion_requested_at FROM users WHERE id = $1', [userId]);
    expect(row.deletion_requested_at).not.toBeNull();
    expect(await db.query('SELECT 1 FROM sessions WHERE user_id = $1 AND revoked_at IS NULL', [userId])).toEqual([]);
  });

  it('purges only the accounts whose deadline has passed, with their rows', async () => {
    const waiting = { id: await storedUser(app) };
    await db.query(`UPDATE users SET deletion_requested_at = now(), purge_after = now() + interval '1 day' WHERE id = $1`, [waiting.id]);
    try {
      await app.get(AccountPurgeService, { strict: false }).purge();
      expect(await db.query('SELECT 1 FROM users WHERE id = $1', [userId])).toEqual([]);
      expect(await db.query('SELECT 1 FROM sessions WHERE user_id = $1', [userId])).toEqual([]);
      expect(await db.query('SELECT 1 FROM users WHERE id = $1', [waiting.id])).toHaveLength(1);
    } finally {
      await db.query('DELETE FROM users WHERE id = $1', [waiting.id]);
    }
  });
});
