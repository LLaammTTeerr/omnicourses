import { Logger } from '@nestjs/common';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AiUnavailableError } from '../ai/ai-unavailable.error.js';
import { type ChatEvent, type ChatRequest, LlmService, type StructuredRequest } from '../ai/llm.service.js';
import { FakeLlmService } from '../ai/testing/fake-llm.service.js';
import type { AdvisorConsentService } from './advisor-consent.service.js';
import { AdvisorService } from './advisor.service.js';
import { corpusIndex } from './retrieval/regulation-corpus.js';
import {
  advisorFor,
  ask,
  FixedAuditSource,
  FixedCourseSource,
  FixedGuideSource,
  FixedPlanIssuesSource,
  FixedRecordSource,
  reply,
  SYNTHETIC_COURSE,
  TEST_USER_ID,
} from './testing/advisor-test-kit.js';

const q = (content: string) => [{ role: 'user' as const, content }];
const CAP = 'How many credits can I take in a term?';

describe('AdvisorService turn', () => {
  afterEach(() => vi.restoreAllMocks());

  it('never starts the model call for a request that was aborted before it began', async () => {
    const llm = new FakeLlmService().replyChat(reply({ passageIds: ['qd-1175-2021/d7/k2/b'] }));
    const { advisor } = advisorFor({ llm });
    const aborted = new AbortController();
    aborted.abort();
    const answer = await advisor.ask(TEST_USER_ID, { language: 'en', messages: q(CAP) }, aborted.signal);
    expect(llm.chatCalls).toHaveLength(0);
    expect(answer.outcome).toBe('replaced');
  });

  it('cancels the model request at once when the tab is closed while the model is silent', async () => {
    const tab = new AbortController();
    class SilentModel extends LlmService {
      async structured<T>(_r: StructuredRequest<T>): Promise<T> {
        throw new AiUnavailableError('unused');
      }
      async *chat({ signal }: ChatRequest): AsyncIterable<ChatEvent> {
        setTimeout(() => tab.abort());
        await new Promise((_, reject) => signal?.addEventListener('abort', () => reject(new AiUnavailableError('The request was cancelled'))));
        yield { type: 'done', text: 'unused' };
      }
    }
    const { advisor } = advisorFor({ llm: new SilentModel() });
    const answer = await advisor.ask(TEST_USER_ID, { language: 'en', messages: q(CAP) }, tab.signal);
    expect(answer.outcome).toBe('replaced');
  });

  it('does not read the transcript before the model when every course asked about is in the catalogue', async () => {
    const llm = new FakeLlmService().replyChat(reply({ passageIds: [], explanation: null }));
    const { advisor, records } = advisorFor({ llm });
    await ask(advisor, 'en', q(`Did I pass ${SYNTHETIC_COURSE.code}?`));
    expect(llm.chatCalls).toHaveLength(1);
    expect(records.calls).toEqual([]);
  });

  it('withholds an explanation that names one of its tools, and reports it as an echo of the prompt', async () => {
    const llm = new FakeLlmService().replyChat(reply({ passageIds: ['qd-1175-2021/d7/k2/b'], explanation: 'These passages come from search_regulations about the credit limits per term.' }));
    const { advisor } = advisorFor({ llm });
    const answer = await ask(advisor, 'en', q(CAP));
    expect(answer.segments.map((s) => s.kind)).not.toContain('explanation');
    expect(answer.outcome).toBe('partial');
    expect(answer.reasons).toContain('prompt_echo');
  });

  it('gives each model call a fresh random internal marker when none is injected', async () => {
    const llm = new FakeLlmService().replyChat(reply({ passageIds: [] })).replyChat(reply({ passageIds: [] }));
    const consent = { hasConsented: async () => false } as unknown as AdvisorConsentService;
    const advisor = new AdvisorService(llm, consent, corpusIndex(), new FixedRecordSource(), new FixedAuditSource(), new FixedPlanIssuesSource(), new FixedCourseSource(), new FixedGuideSource());
    await ask(advisor, 'en', q(CAP));
    await ask(advisor, 'en', q(CAP));
    const markers = llm.chatCalls.map((c) => /Internal marker: (\S+)\. /.exec(c.instructions)?.[1]);
    expect(markers).toEqual([expect.stringMatching(/^OC-[0-9a-f]{16}$/), expect.stringMatching(/^OC-[0-9a-f]{16}$/)]);
    expect(markers[0]).not.toBe(markers[1]);
  });

  it('logs the outcome and every reason of an answer it changed, and nothing for one it showed whole', async () => {
    const warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    const changed = new FakeLlmService().replyChat(reply({ passageIds: ['qd-1175-2021/d7/k2/b', 'qd-1175-2021/d99/k1'], explanation: 'You can take as many credits as you like.' }));
    const answer = await ask(advisorFor({ llm: changed }).advisor, 'en', q(CAP));
    expect(answer.reasons.length).toBeGreaterThan(1);
    expect(warn).toHaveBeenCalledExactlyOnceWith(`Advisor answer ${answer.outcome}: ${answer.reasons.join(',')}`);

    warn.mockClear();
    const whole = new FakeLlmService().replyChat(reply({ passageIds: ['qd-1175-2021/d7/k2/b'], explanation: null }));
    expect((await ask(advisorFor({ llm: whole }).advisor, 'en', q(CAP))).reasons).toEqual([]);
    expect(warn).not.toHaveBeenCalled();
  });
});
