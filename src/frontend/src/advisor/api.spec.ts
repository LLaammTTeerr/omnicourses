import { afterEach, describe, expect, it } from 'vitest';
import { cleanInput } from '../../../backend/src/advisor/retrieval/text.js';
import { HttpError } from '../api.js';
import { signedInPinia } from '../testing/signed-in.js';
import { contractEnum, contractMaxItems, contractMaxLength, contractNullable, contractShape, nullableKeys, type Shape } from '../testing/contract.js';
import { mockApi, restoreMocksAfterCheckingCalls, sentBody, status } from '../testing/fetch.js';
import {
  ADVISOR_LIMITS,
  ADVISOR_OUTCOMES,
  AI_UNAVAILABLE_REASONS,
  ask,
  askFailure,
  conversation,
  fetchConsent,
  grantConsent,
  MESSAGE_ROLES,
  secondsToWait,
  SEGMENT_KINDS,
  withdrawConsent,
  type AdvisorAnswer,
  type AdvisorCitation,
  type AdvisorConsent,
  type AdvisorGuideLink,
  type AdvisorPlanRef,
  type AdvisorMessage,
  type AdvisorSegment,
  type AiUnavailable,
  type AskBody,
} from './api.js';
import { answerOf } from './testing/fixtures.js';

afterEach(restoreMocksAfterCheckingCalls);

describe('advisor types against the contract', () => {
  it.each([
    ['AdvisorAnswerDto', { outcome: 'required', segments: 'required', badge: 'required', reasons: 'required', promptVersion: 'required' } satisfies Shape<AdvisorAnswer>],
    ['AdvisorSegmentDto', { kind: 'required', text: 'required', citation: 'required', guide: 'optional', plans: 'optional' } satisfies Shape<AdvisorSegment>],
    ['AdvisorGuideLinkDto', { id: 'required', version: 'required', outOfDate: 'required' } satisfies Shape<AdvisorGuideLink>],
    ['AdvisorPlanRefDto', { number: 'required', planId: 'required' } satisfies Shape<AdvisorPlanRef>],
    ['AdvisorCitationDto', { id: 'required', label: 'required', document: 'required', pages: 'required' } satisfies Shape<AdvisorCitation>],
    ['AdvisorMessageDto', { role: 'required', content: 'required' } satisfies Shape<AdvisorMessage>],
    ['AskDto', { language: 'required', messages: 'required' } satisfies Shape<AskBody>],
    ['AdvisorConsentDto', { consented: 'required', consentedAt: 'required' } satisfies Shape<AdvisorConsent>],
    ['AiUnavailableDto', { statusCode: 'required', code: 'required', message: 'required', reason: 'optional' } satisfies Shape<AiUnavailable>],
  ])('%s has the fields the screen reads', (schema, shape) => {
    expect(contractShape(schema)).toEqual(shape);
  });

  it('marks the same fields nullable', () => {
    expect(contractNullable('AdvisorSegmentDto')).toEqual(nullableKeys<AdvisorSegment>({ citation: true }));
    expect(contractNullable('AdvisorConsentDto')).toEqual(nullableKeys<AdvisorConsent>({ consentedAt: true }));
    expect(contractNullable('AdvisorAnswerDto')).toEqual([]);
  });

  it('knows every segment kind, outcome, role, language and unavailable reason of the contract', () => {
    expect([...SEGMENT_KINDS].sort()).toEqual(contractEnum('AdvisorSegmentDto', 'kind'));
    expect([...ADVISOR_OUTCOMES].sort()).toEqual(contractEnum('AdvisorAnswerDto', 'outcome'));
    expect([...MESSAGE_ROLES].sort()).toEqual(contractEnum('AdvisorMessageDto', 'role'));
    expect(contractEnum('AskDto', 'language')).toEqual(['en', 'vi']);
    expect([...AI_UNAVAILABLE_REASONS].sort()).toEqual(contractEnum('AiUnavailableDto', 'reason'));
  });

  it('uses the contract’s limits on the conversation', () => {
    expect(contractMaxItems('AskDto', 'messages')).toBe(ADVISOR_LIMITS.messages);
    expect(contractMaxLength('AdvisorMessageDto', 'content')).toBe(ADVISOR_LIMITS.answerLength);
  });
});

describe('conversation', () => {
  const turn = (question: string, text = 'answer') => ({ question, answer: answerOf([{ kind: 'notice', text, citation: null }]) });

  it('sends the earlier turns as the answers’ segment text, then the question', () => {
    const answer = answerOf([
      { kind: 'engine', text: 'fact', citation: null },
      { kind: 'passage', text: 'clause', citation: { id: 'p', label: 'Điều 1', document: 'QĐ', pages: [1] } },
    ]);
    expect(conversation([{ question: 'q1', answer }], 'q2')).toEqual([
      { role: 'user', content: 'q1' },
      { role: 'assistant', content: 'fact\n\nclause' },
      { role: 'user', content: 'q2' },
    ]);
  });

  it('leaves a segment of an unknown kind out of the history', () => {
    const unknown = { kind: 'raw_model_text', text: 'unchecked', citation: null } as unknown as AdvisorSegment;
    const [, assistant] = conversation([{ question: 'q', answer: answerOf([unknown, { kind: 'notice', text: 'kept', citation: null }]) }], 'next');
    expect(assistant!.content).toBe('kept');
  });

  it('cuts an earlier answer to the longest one the server takes', () => {
    const [, assistant] = conversation([turn('q', 'x'.repeat(ADVISOR_LIMITS.answerLength + 10))], 'next');
    expect(assistant!.content).toHaveLength(ADVISOR_LIMITS.answerLength);
  });

  const serverLength = (messages: AdvisorMessage[]) => messages.reduce((sum, m) => sum + cleanInput(m.content).length, 0);

  it('sends an earlier answer the server takes when its ellipses grow under NFKC', () => {
    const [, assistant] = conversation([turn('q', '…'.repeat(ADVISOR_LIMITS.answerLength))], 'next');
    expect(serverLength([assistant!])).toBeLessThanOrEqual(ADVISOR_LIMITS.answerLength);
  });

  it('cuts an earlier answer between characters, never inside one', () => {
    const [, assistant] = conversation([turn('q', `x${'😀'.repeat(ADVISOR_LIMITS.answerLength)}`)], 'next');
    expect(assistant!.content).toBe(`x${'😀'.repeat(ADVISOR_LIMITS.answerLength / 2 - 1)}`);
  });

  it('measures the whole conversation as the server does, questions included', () => {
    const turns = Array.from({ length: 8 }, () => turn('…'.repeat(600), 'y'.repeat(ADVISOR_LIMITS.answerLength)));
    expect(serverLength(conversation(turns, 'now'))).toBeLessThanOrEqual(ADVISOR_LIMITS.totalLength);
  });

  it('drops the oldest turns past the message limit, keeping the question last', () => {
    const turns = Array.from({ length: 15 }, (_, i) => turn(`q${i}`));
    const messages = conversation(turns, 'now');
    expect(messages).toHaveLength(ADVISOR_LIMITS.messages - 1);
    expect(messages[0]).toEqual({ role: 'user', content: 'q6' });
    expect(messages.at(-1)).toEqual({ role: 'user', content: 'now' });
  });

  it('drops the oldest turns past the total length', () => {
    const long = 'y'.repeat(ADVISOR_LIMITS.answerLength);
    const messages = conversation(Array.from({ length: 8 }, (_, i) => turn(`q${i}`, long)), 'now');
    expect(messages.reduce((sum, m) => sum + m.content.length, 0)).toBeLessThanOrEqual(ADVISOR_LIMITS.totalLength);
    expect(messages[0]).toEqual({ role: 'user', content: 'q3' });
  });
});

describe('askFailure', () => {
  const unavailable = (body: AiUnavailable) => new HttpError('/advisor/ask', 503, 'POST', [body.message], body.code, { ...body });

  it('tells the daily limit from the other 503s, and both from any other failure', () => {
    expect(askFailure(unavailable({ statusCode: 503, code: 'ai_unavailable', message: 'ZZ reworded limit', reason: 'daily_limit' }))).toBe('daily_limit');
    expect(askFailure(unavailable({ statusCode: 503, code: 'ai_unavailable', message: 'AI is unavailable' }))).toBe('unavailable');
    expect(askFailure(new HttpError('/advisor/ask', 500, 'POST'))).toBe('failed');
    expect(askFailure(new TypeError('Failed to fetch'))).toBe('failed');
  });

  it('reads the reason field, not the wording of the message', () => {
    expect(askFailure(unavailable({ statusCode: 503, code: 'ai_unavailable', message: 'Daily AI limit reached, try again tomorrow' }))).toBe('unavailable');
  });

  it('tells the short-window limit’s 429 from the daily limit’s 503', () => {
    expect(askFailure(new HttpError('/advisor/ask', 429, 'POST', ['ThrottlerException: Too Many Requests'], 'too_many_requests'))).toBe('rate_limited');
  });
});

describe('secondsToWait', () => {
  const ADVISOR_WINDOW_SECONDS = 15;
  const refusal = (retryAfterMs: number | null) => new HttpError('/advisor/ask', 429, 'POST', [], 'too_many_requests', null, retryAfterMs);

  it.each([
    [9_000, 9],
    [8_001, 9],
    [0, 1],
  ])('rounds a wait of %i ms up to %i whole seconds, at least one', (retryAfterMs, seconds) => {
    expect(secondsToWait(refusal(retryAfterMs))).toBe(seconds);
  });

  it('waits the limit’s whole window when the refusal names no wait', () => {
    expect(secondsToWait(refusal(null))).toBe(ADVISOR_WINDOW_SECONDS);
    expect(secondsToWait(new TypeError('Failed to fetch'))).toBe(ADVISOR_WINDOW_SECONDS);
  });
});

describe('advisor calls', () => {
  it('asks with the language and messages, signed in', async () => {
    signedInPinia();
    const answer = answerOf([{ kind: 'notice', text: 'n', citation: null }]);
    const fetch = mockApi({ 'POST /advisor/ask': answer });
    const body: AskBody = { language: 'en', messages: [{ role: 'user', content: 'q' }] };
    await expect(ask(body, new AbortController().signal)).resolves.toEqual(answer);
    const init = fetch.mock.calls[0]![1];
    expect(sentBody(init)).toEqual(body);
    expect(new Headers(init?.headers).get('Authorization')).toBe('Bearer zz-token');
  });

  it('reads, grants and withdraws consent', async () => {
    signedInPinia();
    const given = { consented: true, consentedAt: '2026-12-07T08:00:00.000Z' };
    const none = { consented: false, consentedAt: null };
    mockApi({ 'GET /advisor/consent': none, 'PUT /advisor/consent': given, 'DELETE /advisor/consent': none });
    await expect(fetchConsent()).resolves.toEqual(none);
    await expect(grantConsent()).resolves.toEqual(given);
    await expect(withdrawConsent()).resolves.toEqual(none);
  });

  it('throws the 503 so the screen can keep the question', async () => {
    signedInPinia();
    mockApi({ 'POST /advisor/ask': status(503, { statusCode: 503, code: 'ai_unavailable', message: 'ZZ limit', reason: 'daily_limit' } satisfies AiUnavailable) });
    const failure = await ask({ language: 'vi', messages: [{ role: 'user', content: 'q' }] }, new AbortController().signal).catch((e: unknown) => e);
    expect(askFailure(failure)).toBe('daily_limit');
  });
});
