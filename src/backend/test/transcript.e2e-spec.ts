import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { SavedTranscript, TranscriptEntry } from '../src/transcript/transcript-entry.js';
import { TranscriptService } from '../src/transcript/transcript.service.js';
import { bootApp } from './support/app.js';
import { backendPid, waitUntilConnectionsQueuedBehind, within } from './support/locks.js';
import { PASSWORD as password, signedInUser, storedUser } from './support/users.js';

const first: TranscriptEntry[] = [
  { courseCode: 'CSC10001', courseName: 'Introduction to Programming', credits: 4, result: 'graded', grade: 4.5, term: { year: 2025, number: 1 } },
  { courseCode: 'MTH00003', courseName: 'Calculus 1B', credits: 3, result: 'graded', grade: 7.3, term: { year: 2025, number: 1 } },
  { courseCode: 'CSC10001', courseName: 'Introduction to Programming', credits: 4, result: 'graded', grade: 8, term: { year: 2025, number: 3 } },
  { courseCode: 'CSC10002', courseName: 'Programming Techniques', credits: 4, result: 'in_progress', grade: null, term: { year: 2026, number: 1 } },
  { courseCode: 'ENG00001', courseName: 'English 1', credits: 3, result: 'exempt', grade: null, term: { year: 2026, number: 1 } },
  { courseCode: 'PED00001', courseName: 'Physical Education 1', credits: 1, result: 'pass', grade: null, term: { year: 2026, number: 1 } },
];

const SIGN_IN_LIMIT_MS = 3_000;

describe('Transcript against PostgreSQL (e2e)', () => {
  let app: INestApplication;
  let db: DataSource;
  const http = () => request(app.getHttpServer());

  beforeAll(async () => {
    app = await bootApp();
    db = app.get(DataSource);
  });

  afterAll(async () => {
    await app?.close();
  });

  it('starts empty, saves the reviewed rows and returns them oldest term first', async () => {
    const { token } = await signedInUser(app);
    const auth = { Authorization: `Bearer ${token}` };
    expect((await http().get('/api/users/me/transcript').set(auth).expect(200)).body).toEqual({ rows: [], updatedAt: null });

    const saved = await http().put('/api/users/me/transcript').set(auth).send({ rows: [...first].reverse() }).expect(200);
    expect(saved.body.rows).toEqual(first);
    expect((await http().get('/api/users/me/transcript').set(auth).expect(200)).body).toEqual(saved.body);
  });

  it('replaces the whole transcript on the next save (UC-02 A5)', async () => {
    const { token } = await signedInUser(app);
    const auth = { Authorization: `Bearer ${token}` };
    await http().put('/api/users/me/transcript').set(auth).send({ rows: first }).expect(200);
    const second = [{ ...first[1], grade: 9 }];
    expect((await http().put('/api/users/me/transcript').set(auth).send({ rows: second }).expect(200)).body).toEqual({ rows: second, updatedAt: expect.any(String) });
    expect((await http().put('/api/users/me/transcript').set(auth).send({ rows: [] }).expect(200)).body).toEqual({ rows: [], updatedAt: null });
  });

  describe('on two devices', () => {
    async function student() {
      const { token } = await signedInUser(app);
      const auth = { Authorization: `Bearer ${token}` };
      return {
        load: async () => (await http().get('/api/users/me/transcript').set(auth).expect(200)).body,
        save: (rows: TranscriptEntry[], expectedUpdatedAt?: string | null) => http().put('/api/users/me/transcript').set(auth).send({ rows, expectedUpdatedAt }),
      };
    }

    it('refuses rows edited from an older copy and changes nothing, so neither device overwrites the other unnoticed', async () => {
      const { load, save } = await student();
      const onBoth = (await save([first[0]!]).expect(200)).body;
      const phone = (await save([first[0]!, first[1]!], onBoth.updatedAt).expect(200)).body;
      expect(phone.updatedAt).not.toBe(onBoth.updatedAt);

      const laptop = await save([{ ...first[0]!, grade: 9 }], onBoth.updatedAt).expect(409);
      expect(laptop.body).toMatchObject({ statusCode: 409, code: 'transcript_changed' });
      expect(await load()).toEqual(phone);
      await save([{ ...first[0]!, grade: 9 }], phone.updatedAt).expect(200);
    });

    it('takes null as the version of an empty copy', async () => {
      const { load, save } = await student();
      const { updatedAt: nothingSaved } = await load();
      const phone = (await save([first[0]!], nothingSaved).expect(200)).body;
      await save([first[1]!], nothingSaved).expect(409);
      expect(await load()).toEqual(phone);

      await save([], phone.updatedAt).expect(200);
      await save([first[1]!], phone.updatedAt).expect(409);
      expect(await load()).toEqual({ rows: [], updatedAt: null });
      await save([first[1]!], null).expect(200);
    });

    it('lets only one of two saves sent together from the same copy through', async () => {
      const { load, save } = await student();
      const { updatedAt } = (await save([first[0]!]).expect(200)).body;
      const answers = await Promise.all([save([first[1]!], updatedAt), save([first[2]!], updatedAt)]);
      expect(answers.map(({ status }) => status).sort()).toEqual([200, 409]);
      expect(await load()).toEqual(answers.find(({ status }) => status === 200)!.body);
    });

    it('replaces whatever is saved when the save names no copy', async () => {
      const { load, save } = await student();
      await save([first[0]!]).expect(200);
      const replaced = (await save([first[1]!]).expect(200)).body;
      expect(replaced.rows).toEqual([first[1]]);
      expect(await load()).toEqual(replaced);
    });
  });

  it('returns the same course twice in one term in the same order on every read', async () => {
    const userId = await storedUser(app);
    const transcript = app.get(TranscriptService);
    const { rows: saved } = await transcript.replace(userId, [first[0]!, { ...first[0]!, grade: 6 }, first[1]!]);
    await db.query(
      'WITH moved AS (DELETE FROM transcript_rows WHERE user_id = $1 AND grade = $2 RETURNING *) INSERT INTO transcript_rows SELECT * FROM moved',
      [userId, saved[0]!.grade],
    );
    expect(await transcript.rowsFor(userId)).toEqual(saved);
  });

  it('keeps the saved transcript when a save is refused', async () => {
    const { token } = await signedInUser(app);
    const auth = { Authorization: `Bearer ${token}` };
    await http().put('/api/users/me/transcript').set(auth).send({ rows: first }).expect(200);

    const { grade: _noGrade, ...gradeless } = first[1]!;
    const { term: _noTerm, ...termless } = first[1]!;
    const { result: _noResult, ...resultless } = first[1]!;
    await http().put('/api/users/me/transcript').set(auth).send({ rows: [first[0], gradeless] }).expect(400);
    await http().put('/api/users/me/transcript').set(auth).send({ rows: [first[0], termless] }).expect(400);
    await http().put('/api/users/me/transcript').set(auth).send({ rows: [first[0], resultless] }).expect(400);
    await http().put('/api/users/me/transcript').set(auth).send({ rows: [{ ...first[4], grade: 8 }] }).expect(400);
    await http().put('/api/users/me/transcript').set(auth).send({ rows: [{ ...first[0], term: { year: 2025, number: 4 } }] }).expect(400);
    expect((await http().get('/api/users/me/transcript').set(auth).expect(200)).body.rows).toEqual(first);
  });

  it.each([
    ['an empty list as a term', { ...first[0], term: [] }, 'rows.0.term must be an object'],
    ['a list holding a term', { ...first[0], term: [first[0]!.term] }, 'rows.0.term must be an object'],
    ['an empty list as a row', [], 'each value in rows must be an object'],
    ['a list holding a row', [first[0]], 'each value in rows must be an object'],
  ])('answers 400 to %s and keeps the saved transcript', async (_, row, message) => {
    const { token } = await signedInUser(app);
    const auth = { Authorization: `Bearer ${token}` };
    await http().put('/api/users/me/transcript').set(auth).send({ rows: first }).expect(200);

    expect((await http().put('/api/users/me/transcript').set(auth).send({ rows: [row] }).expect(400)).body.message).toEqual([message]);
    expect((await http().get('/api/users/me/transcript').set(auth).expect(200)).body.rows).toEqual(first);
  });

  it('stores a grade exactly when the result is graded, even past the API', async () => {
    const userId = await storedUser(app);
    const insert = (result: string, grade: number | null) =>
      db.query(
        `INSERT INTO transcript_rows (user_id, course_code, course_name, credits, result, grade, term_year, term_number) VALUES ($1, 'CSC10001', 'Introduction to Programming', 4, $2, $3, 2025, 1)`,
        [userId, result, grade],
      );
    await expect(insert('graded', null)).rejects.toThrow(/ck_transcript_rows_grade_iff_graded/);
    await expect(insert('exempt', 8)).rejects.toThrow(/ck_transcript_rows_grade_iff_graded/);
    await expect(insert('audited', null)).rejects.toThrow(/ck_transcript_rows_result/);
    await insert('graded', 8);
    await insert('fail', null);
  });

  it('strips a field the row does not have', async () => {
    const { token } = await signedInUser(app);
    const auth = { Authorization: `Bearer ${token}` };
    const saved = await http().put('/api/users/me/transcript').set(auth).send({ rows: [{ ...first[0], studentId: 'x' }] }).expect(200);
    expect(saved.body.rows).toEqual([first[0]]);
  });

  it('refuses a grade too small to write without an exponent with a 400, not a 500', async () => {
    const { token } = await signedInUser(app);
    const refused = await http().put('/api/users/me/transcript').set({ Authorization: `Bearer ${token}` }).send({ rows: [{ ...first[0], grade: 1e-7 }] }).expect(400);
    expect(refused.body.code).toBe('validation_failed');
  });

  it('waits for a save in progress instead of merging with it', async () => {
    const { token, userId } = await signedInUser(app);
    await http().put('/api/users/me/transcript').set('Authorization', `Bearer ${token}`).send({ rows: first }).expect(200);

    const other = db.createQueryRunner();
    await other.connect();
    let saving!: Promise<SavedTranscript>;
    try {
      await other.startTransaction();
      const pid = await backendPid(other);
      await other.query('SELECT 1 FROM users WHERE id = $1 FOR NO KEY UPDATE', [userId]);
      await other.query('DELETE FROM transcript_rows WHERE user_id = $1', [userId]);
      await other.query(
        `INSERT INTO transcript_rows (user_id, course_code, course_name, credits, result, grade, term_year, term_number) VALUES ($1, 'BAA00101', 'Marxist-Leninist Philosophy', 3, 'graded', 7, 2025, 1)`,
        [userId],
      );

      saving = app.get(TranscriptService).replace(userId, [first[3]!]);
      await waitUntilConnectionsQueuedBehind(db, pid);
      await other.commitTransaction();
    } finally {
      if (other.isTransactionActive) await other.rollbackTransaction();
      await other.release();
    }

    expect((await saving).rows).toEqual([first[3]]);
  });

  it('lets the student sign in while a save is in progress', async () => {
    const { token, userId, email } = await signedInUser(app);
    await http().put('/api/users/me/transcript').set('Authorization', `Bearer ${token}`).send({ rows: first }).expect(200);

    const other = db.createQueryRunner();
    await other.connect();
    let saving!: Promise<unknown>;
    try {
      await other.startTransaction();
      const pid = await backendPid(other);
      await other.query('DELETE FROM transcript_rows WHERE user_id = $1', [userId]);
      saving = app.get(TranscriptService).replace(userId, [first[3]!]);
      await waitUntilConnectionsQueuedBehind(db, pid);

      const signIn = http().post('/api/auth/sign-in').send({ email, password }).then((response) => response.status);
      expect(await within(signIn, SIGN_IN_LIMIT_MS)).toBe(200);
      await waitUntilConnectionsQueuedBehind(db, pid);
    } finally {
      if (other.isTransactionActive) await other.rollbackTransaction();
      await other.release();
    }
    await saving;
  });

  it('tells a listener, inside the transaction, whether the save changed the stored rows and whether any were stored before (ADR 0018)', async () => {
    const userId = await storedUser(app);
    const transcript = app.get(TranscriptService);
    const told: object[] = [];
    const remove = transcript.onSaved(async (tx, save) => {
      if (save.userId !== userId) return;
      const [{ n }] = await tx.query('SELECT count(*)::int AS n FROM transcript_rows WHERE user_id = $1', [userId]);
      told.push({ wasEmpty: save.wasEmpty, changed: save.changed, rows: n, keys: Object.keys(save).sort() });
    });
    try {
      await transcript.replace(userId, [first[0]!, first[1]!]);
      await transcript.replace(userId, [first[1]!, first[0]!]);
      await transcript.replace(userId, [first[0]!, { ...first[1]!, grade: 7.34 }]);
      await transcript.replace(userId, [first[0]!, first[1]!, first[1]!]);
      await transcript.replace(userId, [first[0]!]);
      await transcript.replace(userId, []);
      await transcript.replace(userId, []);
    } finally {
      remove();
    }
    await transcript.replace(userId, first);
    const keys = ['changed', 'userId', 'wasEmpty'];
    expect(told).toEqual([
      { wasEmpty: true, changed: true, rows: 2, keys },
      { wasEmpty: false, changed: false, rows: 2, keys },
      { wasEmpty: false, changed: false, rows: 2, keys },
      { wasEmpty: false, changed: true, rows: 3, keys },
      { wasEmpty: false, changed: true, rows: 1, keys },
      { wasEmpty: false, changed: true, rows: 0, keys },
      { wasEmpty: true, changed: false, rows: 0, keys },
    ]);
  });

  it('rolls the save back when a listener fails', async () => {
    const userId = await storedUser(app);
    const transcript = app.get(TranscriptService);
    await transcript.replace(userId, [first[0]!]);
    const remove = transcript.onSaved(async (_tx, save) => {
      if (save.userId === userId) throw new Error('synthetic listener failure');
    });
    try {
      await expect(transcript.replace(userId, [first[1]!])).rejects.toThrow('synthetic listener failure');
    } finally {
      remove();
    }
    expect(await transcript.rowsFor(userId)).toEqual([first[0]]);
  });

  it("shows each student only their own transcript and serves it to other modules", async () => {
    const a = await signedInUser(app);
    const b = await signedInUser(app);
    await http().put('/api/users/me/transcript').set('Authorization', `Bearer ${a.token}`).send({ rows: first }).expect(200);
    expect((await http().get('/api/users/me/transcript').set('Authorization', `Bearer ${b.token}`).expect(200)).body).toEqual({ rows: [], updatedAt: null });

    expect(await app.get(TranscriptService).rowsFor(a.userId)).toEqual(first);
  });

  it('is included in the account export and removed with the account (ADR 0004)', async () => {
    const { token, userId } = await signedInUser(app);
    const auth = { Authorization: `Bearer ${token}` };
    await http().put('/api/users/me/transcript').set(auth).send({ rows: first }).expect(200);
    const exported = await http().get('/api/users/me/export').set(auth).expect(200);
    expect(exported.body.tables.transcript_rows).toHaveLength(first.length);

    await db.query('DELETE FROM users WHERE id = $1', [userId]);
    expect(await db.query('SELECT 1 FROM transcript_rows WHERE user_id = $1', [userId])).toEqual([]);
  });
});
