import { flushPromises } from '@vue/test-utils';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { effectScope, type EffectScope } from 'vue';
import { mockApi, sentBody, status, writesOf } from '../testing/fetch.js';
import { signedInPinia } from '../testing/signed-in.js';
import type { DegreeAudit } from './api.js';
import { auditWithCourseInProgress, inProgressRow } from './testing/fixtures.js';
import { courseKey, TYPING_PAUSE_MS, useWhatIf } from './what-if.js';

const RETAKEN = inProgressRow();
const FAILED_BEFORE = inProgressRow({ result: 'graded', grade: 4, term: { year: 2025, number: 1 } });
const OTHER = inProgressRow({ courseCode: 'ZZ415' });
const FIRST = courseKey(RETAKEN.term, RETAKEN.courseCode);
const SECOND = courseKey(OTHER.term, OTHER.courseCode);

const averageOf = (audit: DegreeAudit | null) => audit?.gpa.accumulatedAverage;
const reply = (accumulatedAverage: number) => Response.json(auditWithCourseInProgress(null, { accumulatedAverage }));

let scope: EffectScope;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  signedInPinia();
  scope = effectScope();
});

afterEach(() => {
  scope.stop();
  vi.useRealTimers();
});

function whatIf(preview: () => Response | Promise<Response>, transcript: unknown = { rows: [FAILED_BEFORE, RETAKEN, OTHER] }) {
  const fetch = mockApi({ 'GET /users/me/transcript': transcript, 'POST /users/me/audit/preview': preview });
  return { ...scope.run(() => useWhatIf())!, fetch };
}

function heldReplies() {
  const replies: ((response: Response) => void)[] = [];
  return { replies, held: () => new Promise<Response>((answer) => replies.push(answer)) };
}

async function pauseTyping(): Promise<void> {
  await vi.advanceTimersByTimeAsync(TYPING_PAUSE_MS);
  await flushPromises();
}

it('sends the whole transcript once typing pauses, with a grade only where one was typed for a course in progress', async () => {
  const { typed, fetch } = whatIf(() => reply(8));
  for (const text of ['8', '8,', '8,5']) {
    typed[FIRST] = text;
    await flushPromises();
  }
  expect(fetch).not.toHaveBeenCalled();
  await pauseTyping();
  expect(writesOf(fetch).map(([, init]) => sentBody(init))).toEqual([{ rows: [FAILED_BEFORE, { ...RETAKEN, result: 'graded', grade: 8.5 }, OTHER] }]);
});

it('keeps the answer for the newest grades when an older one arrives after it', async () => {
  const { replies, held } = heldReplies();
  const { typed, projected } = whatIf(held);
  typed[FIRST] = '6';
  await pauseTyping();
  typed[FIRST] = '9';
  await pauseTyping();
  replies[1]!(reply(8.5));
  await flushPromises();
  replies[0]!(reply(7));
  await flushPromises();
  expect(averageOf(projected.value)).toBe(8.5);
});

it('takes the answer away as soon as a grade changes, and ignores one that arrives while the student types on', async () => {
  const { replies, held } = heldReplies();
  const { typed, projected, status: state } = whatIf(held);
  typed[FIRST] = '6';
  await pauseTyping();
  replies[0]!(reply(7));
  await flushPromises();
  expect(averageOf(projected.value)).toBe(7);

  typed[FIRST] = '9';
  await flushPromises();
  expect([projected.value, state.value]).toEqual([null, 'loading']);

  await pauseTyping();
  typed[SECOND] = '5';
  await flushPromises();
  replies[1]!(reply(8.5));
  await flushPromises();
  expect([projected.value, state.value]).toEqual([null, 'loading']);
});

it('marks a bad number once typing pauses, until that number is mended, and sends nothing before', async () => {
  const { typed, isRefused, fetch } = whatIf(() => reply(8));
  typed[SECOND] = '10.5';
  await flushPromises();
  expect(isRefused(SECOND)).toBe(false);
  await pauseTyping();
  expect(isRefused(SECOND)).toBe(true);
  typed[FIRST] = '8';
  await flushPromises();
  expect([FIRST, SECOND].map(isRefused)).toEqual([false, true]);
  await pauseTyping();
  expect(writesOf(fetch)).toEqual([]);
  typed[SECOND] = '10';
  await flushPromises();
  expect(isRefused(SECOND)).toBe(false);
  await pauseTyping();
  expect(writesOf(fetch)).toHaveLength(1);
});

it('asks nothing when no grade is typed, nor when the only one is cleared before the pause ends', async () => {
  const { typed, projected, status: state, fetch } = whatIf(() => reply(8));
  await pauseTyping();
  typed[FIRST] = '8';
  await flushPromises();
  typed[FIRST] = ' ';
  await pauseTyping();
  expect(fetch).not.toHaveBeenCalled();
  expect([projected.value, state.value]).toEqual([null, 'loaded']);
});

it('fails when the transcript or the preview does not answer, and asks both again on retry', async () => {
  const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
  const transcripts = [status(500)(), Response.json({ rows: [RETAKEN] })];
  const previews = [status(500)(), reply(8)];
  const { typed, projected, status: state, retry } = whatIf(() => previews.shift()!, () => transcripts.shift()!);
  typed[FIRST] = '8';
  await pauseTyping();
  expect(state.value).toBe('failed');
  void retry();
  await pauseTyping();
  expect(state.value).toBe('failed');
  void retry();
  await pauseTyping();
  expect(averageOf(projected.value)).toBe(8);
  expect(consoleError).toHaveBeenCalledTimes(2);
});

it('sends nothing once the student has left the page', async () => {
  const { typed, fetch } = whatIf(() => reply(8));
  typed[FIRST] = '8';
  await flushPromises();
  scope.stop();
  await pauseTyping();
  expect(fetch).not.toHaveBeenCalled();
});
