import { INestApplication } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { TranscriptEntry } from '../src/transcript/transcript-entry.js';
import { TranscriptService } from '../src/transcript/transcript.service.js';
import { authed } from './support/admin.js';
import { bootApp } from './support/app.js';
import { signedInUser } from './support/users.js';

const PATH = '/api/transcript/components';
const FIRST_TRY: TranscriptEntry = { courseCode: 'ZZ201', courseName: 'Synthetic Two', credits: 4, result: 'graded', grade: 4.5, term: { year: 2025, number: 1 } };
const RETAKE: TranscriptEntry = { ...FIRST_TRY, grade: 8, term: { year: 2025, number: 3 } };
const OTHER: TranscriptEntry = { ...FIRST_TRY, courseCode: 'ZZ101', courseName: 'Synthetic One', grade: 7 };
const PARTS = [
  { name: 'Project', weight: 20, score: null },
  { name: 'Midterm', weight: 30, score: 7.25 },
  { name: 'Final', weight: 50, score: 10 },
];
const WHOLE = [{ name: 'Final', weight: 100, score: 0 }];

const pathOf = ({ courseCode, term }: TranscriptEntry) => `${PATH}/${courseCode}/${term.year}/${term.number}`;
const savedAs = ({ courseCode, term }: TranscriptEntry, parts: object[]) => parts.map((part, position) => ({ courseCode, termYear: term.year, termNumber: term.number, ...part, position }));

describe('Component scores against PostgreSQL (e2e)', () => {
  let app: INestApplication;
  const as = authed(() => app);

  beforeAll(async () => {
    app = await bootApp();
  });

  afterAll(async () => {
    await app?.close();
  });

  async function student(rows = [FIRST_TRY, RETAKE, OTHER]) {
    const account = await signedInUser(app);
    const transcript = app.get(TranscriptService);
    await transcript.replace(account.userId, rows);
    const api = as(account);
    return {
      ...account,
      api,
      read: async () => (await api.get(PATH).expect(200)).body.components,
      save: (attempt: TranscriptEntry, components: object[]) => api.put(pathOf(attempt), { components }),
      saveTranscript: (next: TranscriptEntry[]) => transcript.replace(account.userId, next),
    };
  }

  it('starts empty, saves a list and reads every list back by term, course code and position', async () => {
    const { read, save } = await student();
    expect(await read()).toEqual([]);
    expect((await save(RETAKE, WHOLE).expect(200)).body).toEqual({ components: savedAs(RETAKE, WHOLE) });
    expect((await save(FIRST_TRY, PARTS).expect(200)).body).toEqual({ components: savedAs(FIRST_TRY, PARTS) });
    await save(OTHER, WHOLE).expect(200);
    expect(await read()).toEqual([...savedAs(OTHER, WHOLE), ...savedAs(FIRST_TRY, PARTS), ...savedAs(RETAKE, WHOLE)]);
  });

  it('replaces and clears the list of one attempt and leaves the other attempt of the course', async () => {
    const { read, save } = await student();
    await save(FIRST_TRY, PARTS).expect(200);
    await save(RETAKE, PARTS).expect(200);
    await save(FIRST_TRY, WHOLE).expect(200);
    expect(await read()).toEqual([...savedAs(FIRST_TRY, WHOLE), ...savedAs(RETAKE, PARTS)]);
    expect((await save(FIRST_TRY, []).expect(200)).body).toEqual({ components: [] });
    expect(await read()).toEqual(savedAs(RETAKE, PARTS));
  });

  it('answers 404 for a course or a term the transcript does not have', async () => {
    const { read, save } = await student([FIRST_TRY]);
    expect((await save(RETAKE, WHOLE).expect(404)).body.code).toBe('not_found');
    await save(OTHER, WHOLE).expect(404);
    expect(await read()).toEqual([]);
  });

  it('answers 400 to a refused list or path and keeps what is saved', async () => {
    const { api, read, save } = await student();
    await save(FIRST_TRY, PARTS).expect(200);
    expect((await save(FIRST_TRY, [{ ...WHOLE[0], weight: 99 }]).expect(400)).body.message).toEqual(['components must have weights that add up to 100']);
    await save(FIRST_TRY, [{ ...WHOLE[0], score: 7.125 }]).expect(400);
    await api.put(`${PATH}/ZZ201/99999/1`, { components: WHOLE }).expect(400);
    expect(await read()).toEqual(savedAs(FIRST_TRY, PARTS));
  });

  it('shows and changes only the scores of the signed-in student', async () => {
    const owner = await student();
    const stranger = await student([]);
    const classmate = await student();
    await owner.save(FIRST_TRY, PARTS).expect(200);
    expect(await stranger.read()).toEqual([]);
    await stranger.save(FIRST_TRY, WHOLE).expect(404);
    await classmate.save(FIRST_TRY, WHOLE).expect(200);
    await classmate.saveTranscript([]);
    expect(await classmate.read()).toEqual([]);
    expect(await owner.read()).toEqual(savedAs(FIRST_TRY, PARTS));
  });

  it('keeps the scores of an attempt that a transcript save keeps, and deletes the others', async () => {
    const { read, save, saveTranscript } = await student();
    await save(FIRST_TRY, PARTS).expect(200);
    await save(RETAKE, PARTS).expect(200);
    await saveTranscript([{ ...FIRST_TRY, grade: 5 }, OTHER]);
    expect(await read()).toEqual(savedAs(FIRST_TRY, PARTS));
    await saveTranscript([FIRST_TRY, RETAKE]);
    expect(await read()).toEqual(savedAs(FIRST_TRY, PARTS));
  });

  it('changes neither the transcript nor the degree audit', async () => {
    const { api, save } = await student();
    const seen = async () => {
      const answers = [await api.get('/api/users/me/transcript'), await api.get('/api/users/me/audit')];
      return answers.map(({ status, body }) => ({ status, body }));
    };
    const before = await seen();
    await save(FIRST_TRY, WHOLE).expect(200);
    expect(await seen()).toEqual(before);
  });

  it('is in the account export and goes with the account (ADR 0004)', async () => {
    const { api, save, userId } = await student();
    await save(FIRST_TRY, PARTS).expect(200);
    const exported = await api.get('/api/users/me/export').expect(200);
    expect(exported.body.tables.transcript_component_scores).toHaveLength(PARTS.length);

    const db = app.get(DataSource);
    await db.query('DELETE FROM users WHERE id = $1', [userId]);
    expect(await db.query('SELECT 1 FROM transcript_component_scores WHERE user_id = $1', [userId])).toEqual([]);
  });
});
