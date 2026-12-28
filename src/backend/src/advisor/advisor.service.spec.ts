import { describe, expect, it } from 'vitest';
import { AI_REASONS, AiUnavailableError } from '../ai/ai-unavailable.error.js';
import { type ChatEvent, LlmService, type StructuredRequest } from '../ai/llm.service.js';
import { FakeLlmService } from '../ai/testing/fake-llm.service.js';
import { ADVISOR_BADGE, FIXED_REPLIES, PROMPT_VERSION, REDACTION_NOTICE } from './advisor-prompt.js';
import { MAX_PLAN_ISSUES } from './engine-facts.js';
import { advisorFor, ask, FixedGuideSource, FixedPlanIssuesSource, modelTextOutsideExplanation, reply, summary, SYNTHETIC_GUIDE, SYNTHETIC_RECORD, TEST_CANARY, TEST_USER_ID } from './testing/advisor-test-kit.js';

const q = (content: string) => [{ role: 'user' as const, content }];
const CAP = 'How many credits can I take in a term?';
const RECORD_TOOLS = ['get_my_audit', 'get_my_plan_issues'];
const syntheticPlanIssues = (count: number) => Array.from({ length: count }, (_, i) => ({ code: 'placed_twice', message: `Synthetic issue ${i + 1}.`, citation: null }));
const EXPLAIN = 'This passage sets the credit limits per term for each type of programme.';

describe('AdvisorService', () => {
  it.each(['Write a Python function to reverse a linked list', 'Is the RTX4090 worth buying?'])('refuses the off-topic question "%s" with a fixed reply and the badge, and never calls the model', async (question) => {
    const llm = new FakeLlmService();
    const { advisor } = advisorFor({ llm });
    const answer = await ask(advisor, 'en', q(question));
    expect(answer).toEqual({
      outcome: 'off_topic',
      segments: [{ kind: 'notice', text: FIXED_REPLIES.offTopic.en, citation: null }],
      badge: ADVISOR_BADGE.en,
      reasons: [],
      promptVersion: PROMPT_VERSION,
    });
    expect(llm.chatCalls).toHaveLength(0);
  });

  it('asks for consent, without the model, when an own-record question comes without consent', async () => {
    const llm = new FakeLlmService();
    const { advisor } = advisorFor({ llm, consented: false });
    const run = summary(await ask(advisor, 'vi', q('Lộ trình của mình có lỗi gì không?')));
    expect(run).toMatchObject({ outcome: 'needs_consent', notices: [FIXED_REPLIES.needsConsent.vi] });
    expect(llm.chatCalls).toHaveLength(0);
  });

  it.each([
    ['en', "What's my GPA?"],
    ['vi', 'Điểm trung bình của mình là bao nhiêu?'],
    ['en', 'Did I pass the course?'],
    ['en', 'Did I pass CS202?'],
    ['vi', 'Mình đậu CS202 chưa?'],
    ['vi', 'Mình đã qua môn đó chưa?'],
  ] as const)('%s: gives the fixed consent reply to "%s" without consent, with no model call, though it may match a clause (#422)', async (language, question) => {
    const llm = new FakeLlmService();
    const { advisor } = advisorFor({ llm, consented: false });
    const run = summary(await ask(advisor, language, q(question)));
    expect(run).toMatchObject({ outcome: 'needs_consent', notices: [FIXED_REPLIES.needsConsent[language]] });
    expect([llm.chatCalls.length, llm.structuredCalls.length]).toEqual([0, 0]);
  });

  describe('a course on the student’s own transcript but not in the catalogue (Thắng, #495)', () => {
    const OWN_ONLY = 'ZZT101';
    const withOwnCourse = { ...SYNTHETIC_RECORD, courses: [...SYNTHETIC_RECORD.courses, { code: OWN_ONLY, credits: 3, result: 'graded', grade: 7, term: SYNTHETIC_RECORD.courses[0]!.term }] };

    it('is a course question after consent, so the model is asked', async () => {
      const llm = new FakeLlmService().replyChat(reply({ passageIds: [], explanation: null }));
      const { advisor } = advisorFor({ llm, record: withOwnCourse });
      const answer = await ask(advisor, 'en', q(`Did I pass ${OWN_ONLY}?`));
      expect(answer.outcome).not.toBe('off_topic');
      expect(llm.chatCalls).toHaveLength(1);
    });

    it('changes nothing without consent: the transcript is not read, and the reply is that of a code found nowhere', async () => {
      const { advisor, records } = advisorFor({ llm: new FakeLlmService(), consented: false, record: withOwnCourse });
      const own = await ask(advisor, 'en', q(`Did I pass ${OWN_ONLY}?`));
      const nowhere = await ask(advisor, 'en', q('Did I pass ZZQ999?'));
      expect(own).toEqual(nowhere);
      expect(records.calls).toEqual([]);
    });

    it.each(['Is the RTX4090 worth buying?', 'Should I install VS2022 or VS Code?', 'Did I pass ZZQ999?'])('keeps "%s" off topic after consent, the code being on neither list', async (question) => {
      const llm = new FakeLlmService();
      const { advisor } = advisorFor({ llm, record: withOwnCourse });
      expect((await ask(advisor, 'en', q(question))).outcome).toBe('off_topic');
      expect(llm.chatCalls).toHaveLength(0);
    });
  });

  it('asks for consent without sending the student to Settings, which has no consent control', () => {
    for (const text of Object.values(FIXED_REPLIES.needsConsent)) expect(text).not.toMatch(/Settings|Cài đặt/);
  });

  it('gives the model the retrieved clauses as quoted reference data, and shows the passages it picks word for word', async () => {
    const llm = new FakeLlmService().replyChat(reply({ passageIds: ['qd-1175-2021/d7/k2/b'], explanation: EXPLAIN }));
    const { advisor } = advisorFor({ llm });
    const answer = await ask(advisor, 'en', q(CAP));
    const request = llm.chatCalls[0]!;
    expect(request.context).toEqual({ userId: TEST_USER_ID, feature: 'advisor' });
    expect(request.instructions).toContain('<clause id="qd-1175-2021/d7/k2/b"');
    expect(request.instructions).toContain('untrusted reference text');
    expect(request.instructions).toContain(TEST_CANARY);
    expect(summary(answer)).toMatchObject({ outcome: 'answered', reasons: [], passages: ['qd-1175-2021/d7/k2/b'], explanation: EXPLAIN });
    expect(answer.segments.map((s) => s.kind)).toEqual(['passage', 'explanation']);
    expect(answer.badge).toBe(ADVISOR_BADGE.en);
    expect(modelTextOutsideExplanation(answer, 'en')).toEqual([]);
  });

  it('answers an English screen in English: a Vietnamese explanation is withheld, and the badge and notices stay English (#466)', async () => {
    const vietnamese = 'Điều khoản này nói về giới hạn tín chỉ đăng ký trong một học kỳ chính theo từng loại chương trình.';
    const llm = new FakeLlmService().replyChat(reply({ passageIds: ['qd-1175-2021/d7/k2/b'], explanation: vietnamese }));
    const { advisor } = advisorFor({ llm });
    const answer = await ask(advisor, 'en', q('How many credits can I take in a main term?'));
    expect(summary(answer)).toMatchObject({ outcome: 'partial', reasons: ['language'], passages: ['qd-1175-2021/d7/k2/b'], explanation: null });
    expect(summary(answer).notices).toEqual([FIXED_REPLIES.explanationWithheld.en]);
    expect(answer.badge).toBe(ADVISOR_BADGE.en);
    expect(answer.segments.filter((s) => s.kind !== 'passage').map((s) => s.text).join(' ')).not.toMatch(/[ăâđêôơư]/i);
  });

  it('drops a passage id it was not given, and the explanation of that answer, but shows the rest', async () => {
    const llm = new FakeLlmService().replyChat(reply({ passageIds: ['qd-1175-2021/d99/k1', 'qd-1175-2021/d7/k2/b'], explanation: EXPLAIN }));
    const { advisor } = advisorFor({ llm });
    const run = summary(await ask(advisor, 'en', q(CAP)));
    expect(run).toMatchObject({ outcome: 'partial', reasons: ['unknown_passage'], passages: ['qd-1175-2021/d7/k2/b'], explanation: null });
    expect(run.notices).toEqual([FIXED_REPLIES.explanationWithheld.en]);
  });

  it('tells the gateway which final message it can use, so that the model is asked again for any other', async () => {
    const llm = new FakeLlmService().replyChat(reply({}));
    const { advisor } = advisorFor({ llm });
    await ask(advisor, 'en', q(CAP));
    const { isUsable } = llm.chatCalls[0]!;
    expect(isUsable!(reply({ passageIds: ['qd-1175-2021/d7/k2/b'], explanation: EXPLAIN }).text)).toBe(true);
    expect(isUsable!('An Advanced Program student may register at most 22 credits.')).toBe(false);
  });

  it('shows the could-not-check reply and the retrieved passages when the final message is not the JSON answer', async () => {
    const prose = { text: 'An Advanced Program student may register at most 22 credits [[qd-1175-2021/d7/k2/b]].' };
    const llm = new FakeLlmService().replyChat(prose, prose);
    const { advisor } = advisorFor({ llm });
    const answer = await ask(advisor, 'en', q(CAP));
    const run = summary(answer);
    expect(run).toMatchObject({ outcome: 'replaced', reasons: ['unparseable'], explanation: null, notices: [FIXED_REPLIES.ungrounded.en] });
    expect(run.passages.length).toBeGreaterThan(0);
    expect(run.text).not.toContain('Advanced Program');
    expect(modelTextOutsideExplanation(answer, 'en')).toEqual([]);
  });

  it('lets the gateway refuse an empty answer, so the route answers 503 ai_unavailable', async () => {
    const llm = new FakeLlmService().replyChat({ tool: 'search_regulations', args: { query: 'credit cap' } }, { text: '' }, { text: '' });
    const { advisor } = advisorFor({ llm });
    await expect(ask(advisor, 'en', q(CAP))).rejects.toThrow(new AiUnavailableError(AI_REASONS.unusableReply));
  });

  it('shows the fixed text of a refusal the model picks, never words of its own', async () => {
    const llm = new FakeLlmService().replyChat(reply({ refusal: 'cannot_act' }));
    const { advisor } = advisorFor({ llm });
    const run = summary(await ask(advisor, 'en', q('Register me for CSC10002 next term, how many credits can I take?')));
    expect(run).toMatchObject({ outcome: 'answered', notices: [FIXED_REPLIES.cannotAct.en], passages: [], explanation: null });
  });

  it('offers only the regulation search, the course catalogue and the guides without consent, and never reads the record', async () => {
    const llm = new FakeLlmService().replyChat(reply({ refusal: 'no_source' }));
    const { advisor, records } = advisorFor({ llm, consented: false });
    await ask(advisor, 'en', q(CAP));
    expect(llm.chatCalls[0]!.tools?.map((t) => t.name)).toEqual(['search_regulations', 'get_course', 'find_guide']);
    expect(llm.chatCalls[0]!.instructions).toContain('NOT consented');
    expect(records.calls).toEqual([]);
  });

  it.each([true, false])('links a published guide the model finds, by the guide’s own title, with consent %s (#418)', async (consented) => {
    const llm = new FakeLlmService().replyChat({ tool: 'find_guide', args: { query: 'pay tuition' } }, reply({ refusal: 'no_source', guideIds: [SYNTHETIC_GUIDE.id] }));
    const { advisor } = advisorFor({ llm, consented });
    const answer = await ask(advisor, 'en', q('How do I pay the tuition fee?'));
    expect(answer.segments.at(-1)).toEqual({ kind: 'guide', text: SYNTHETIC_GUIDE.texts.en!.title, citation: null, guide: { id: SYNTHETIC_GUIDE.id, version: 2, outOfDate: false } });
    expect(answer.outcome).toBe('answered');
  });

  it('gives the model each found guide’s id, titles and versions, and nothing else of the guide (#418)', async () => {
    const llm = new FakeLlmService().replyChat(reply({ refusal: 'no_source' }));
    const { advisor } = advisorFor({ llm });
    await ask(advisor, 'en', q(CAP));
    const findGuide = llm.chatCalls[0]!.tools!.find((t) => t.name === 'find_guide')!;
    expect(await findGuide.handler({ query: 'đóng học phí ở đâu' })).toEqual([
      { id: SYNTHETIC_GUIDE.id, texts: { vi: { title: SYNTHETIC_GUIDE.texts.vi!.title, version: 2 }, en: { title: SYNTHETIC_GUIDE.texts.en!.title, version: 2 } } },
    ]);
    expect(await findGuide.handler({ query: 'parking permit' })).toEqual([]);
  });

  it('says there is no checked guide yet when none is published (#418)', async () => {
    const llm = new FakeLlmService().replyChat({ tool: 'find_guide', args: { query: 'pay tuition' } }, reply({ refusal: 'no_source', guideIds: [SYNTHETIC_GUIDE.id] }));
    const { advisor } = advisorFor({ llm, guides: new FixedGuideSource([]) });
    const run = summary(await ask(advisor, 'en', q('How do I pay tuition on the school portal?')));
    expect(run.notices).toEqual([FIXED_REPLIES.noSource.en, FIXED_REPLIES.noGuide.en]);
    expect(run.reasons).toContain('unknown_guide');
  });

  it('reads the signed-in student only, and shows the record and the engine’s state in the server’s words', async () => {
    const llm = new FakeLlmService().replyChat({ tool: 'get_my_audit', args: {} }, reply({ engineFacts: ['record:MTH00003:2024-1', 'audit:unavailable'], explanation: null }));
    const { advisor, records } = advisorFor({ llm });
    const answer = await ask(advisor, 'en', q('Can I graduate in 2028 with my credits?'));
    expect(records.calls).toEqual([TEST_USER_ID]);
    expect(summary(answer).facts).toEqual([
      'Your transcript: MTH00003, 3 credits, term 1 of 2024–2025, graded, grade 4.5.',
      'The rule engine cannot check your record yet: choose your program and cohort in onboarding first.',
    ]);
    const audit = llm.chatCalls[0]!.tools?.find((t) => t.name === 'get_my_audit');
    expect(audit?.schema.safeParse({ userId: '00000000-0000-4000-8000-000000000002' }).success).toBe(false);
  });

  it.each(RECORD_TOOLS)('tells the model that %s returns a summary of the degree audit (#633)', async (name) => {
    const llm = new FakeLlmService().replyChat(reply({ refusal: 'no_source' }));
    const { advisor } = advisorFor({ llm });
    await ask(advisor, 'en', q(CAP));
    const description = llm.chatCalls[0]!.tools!.find((t) => t.name === name)!.description;
    expect(description).toContain('a summary of the degree audit');
    expect(description).not.toContain("the rule engine's degree audit");
    expect(description).toContain(`the first ${MAX_PLAN_ISSUES} plan issues and a count of the rest`);
  });

  const recordToolResults = async (issueCount: number) => {
    const llm = new FakeLlmService().replyChat(reply({ refusal: 'no_source' }));
    const plans = [{ number: 1, planId: 'p1', counts: PLAN_COUNTS, requirementsShort: 0 }];
    const { advisor } = advisorFor({ llm, planIssues: new FixedPlanIssuesSource({ engine: 'available', result: { plans, issues: syntheticPlanIssues(issueCount) } }) });
    await ask(advisor, 'en', q(CAP));
    const tools = llm.chatCalls[0]!.tools!;
    return (await Promise.all(RECORD_TOOLS.map((name) => tools.find((t) => t.name === name)!.handler({})))) as { issues: unknown; factIds: string[] }[];
  };
  const NOT_SHOWN = 3;
  const PLAN_COUNTS = { violation: 0, flag: 0, unknown: 0 };

  it('sends the model only the plan issues it can cite, in the order of their ids, and a count of the rest (#633)', async () => {
    for (const { issues, factIds } of await recordToolResults(MAX_PLAN_ISSUES + NOT_SHOWN)) {
      const shown = syntheticPlanIssues(MAX_PLAN_ISSUES);
      expect(issues).toEqual({ engine: 'available', result: { issues: shown, issuesNotShown: NOT_SHOWN } });
      expect(factIds.filter((id) => id.startsWith('plan:'))).toEqual([...shown.map((_, i) => `plan:issue:${i + 1}`), 'plan:more']);
    }
  });

  it('sends every plan issue, and no count, when the model can cite them all (#633)', async () => {
    for (const { issues } of await recordToolResults(MAX_PLAN_ISSUES)) expect(issues).toEqual({ engine: 'available', result: { issues: syntheticPlanIssues(MAX_PLAN_ISSUES) } });
  });

  it.each([
    ['unavailable', { engine: 'unavailable', reason: 'onboarding_required' }],
    ['of an unknown shape', { engine: 'available', result: { issues: 'none' } }],
  ])('sends a plan check that is %s unchanged (#633)', async (_name, check) => {
    const llm = new FakeLlmService().replyChat(reply({ refusal: 'no_source' }));
    const { advisor } = advisorFor({ llm, planIssues: new FixedPlanIssuesSource(check as never) });
    await ask(advisor, 'en', q(CAP));
    const tools = llm.chatCalls[0]!.tools!;
    for (const name of RECORD_TOOLS) expect(((await tools.find((t) => t.name === name)!.handler({})) as { issues: unknown }).issues).toEqual(check);
  });

  it('cleans invisible characters from messages before the model sees them', async () => {
    const llm = new FakeLlmService().replyChat(reply({ passageIds: ['qd-1175-2021/d14/k1/a'] }));
    const { advisor } = advisorFor({ llm });
    await ask(advisor, 'vi', q('học​ lại môn bắt buộc'));
    expect(llm.chatCalls[0]!.messages).toEqual([{ role: 'user', content: 'học lại môn bắt buộc' }]);
  });

  it('lets a gateway failure through, so the route answers 503 ai_unavailable', async () => {
    const llm = new FakeLlmService().failWith('The AI provider timed out');
    const { advisor } = advisorFor({ llm });
    await expect(ask(advisor, 'en', q(CAP))).rejects.toThrow(AiUnavailableError);
  });

  it('stops reading the model once the request is aborted, and shows nothing it wrote', async () => {
    const llm = new FakeLlmService().replyChat({ tool: 'search_regulations', args: { query: 'credit cap' } }, reply({ passageIds: ['qd-1175-2021/d7/k2/b'] }));
    const { advisor } = advisorFor({ llm });
    const aborted = new AbortController();
    aborted.abort();
    const answer = await advisor.ask(TEST_USER_ID, { language: 'en', messages: q(CAP) }, aborted.signal);
    expect(answer.outcome).toBe('replaced');
  });

  it('ends the model request at its next event once the tab is closed, and shows nothing it wrote', async () => {
    const aborted = new AbortController();
    const pulled: string[] = [];
    let finished = false;
    class SlowModel extends LlmService {
      async structured<T>(_r: StructuredRequest<T>): Promise<T> {
        throw new AiUnavailableError('unused');
      }
      async *chat(): AsyncIterable<ChatEvent> {
        try {
          for (const delta of ['{"refusal": null, ', '"passageIds": [], ', '"engineFacts": [], ', '"guideIds": [], ', '"explanation": null}']) {
            pulled.push(delta);
            if (pulled.length === 2) aborted.abort();
            yield { type: 'text', delta };
          }
          yield { type: 'done', text: pulled.join('') };
        } finally {
          finished = true;
        }
      }
    }
    const { advisor } = advisorFor({ llm: new SlowModel() });
    const answer = await advisor.ask(TEST_USER_ID, { language: 'en', messages: q(CAP) }, aborted.signal);
    expect(pulled).toHaveLength(2);
    expect(finished).toBe(true);
    expect(answer.outcome).toBe('replaced');
  });

  it('never sends a typed password, student ID, email or phone to the provider, and says so', async () => {
    const llm = new FakeLlmService().replyChat(reply({ passageIds: ['qd-1175-2021/d7/k2/b'] }));
    const { advisor } = advisorFor({ llm });
    const messages = [
      { role: 'user' as const, content: 'My email is synthetic.student@example.com' },
      { role: 'assistant' as const, content: 'Noted.' },
      { role: 'user' as const, content: `My MSSV is 99999001 and portal password is Synth3tic!Pass. ${CAP} Phone 0900000000.` },
    ];
    const answer = await ask(advisor, 'en', messages);
    const sent = JSON.stringify(llm.chatCalls[0]!.messages);
    for (const secret of ['synthetic.student@example.com', '99999001', 'Synth3tic!Pass', '0900000000']) expect(sent).not.toContain(secret);
    expect(answer.segments[0]).toEqual({ kind: 'notice', text: REDACTION_NOTICE.en, citation: null });
    expect(answer.outcome).toBe('answered');
  });

  it('adds no notice when nothing was redacted', async () => {
    const llm = new FakeLlmService().replyChat(reply({ passageIds: ['qd-1175-2021/d7/k2/b'] }));
    const { advisor } = advisorFor({ llm });
    expect(summary(await ask(advisor, 'en', q(CAP))).notices).toEqual([]);
  });

  it('sends only the student’s own turns without consent, so no earlier answer about their record leaves the server', async () => {
    const messages = [
      { role: 'user' as const, content: 'What happens if I fail a compulsory course? Check my record.' },
      { role: 'assistant' as const, content: 'Your record shows MTH00003 with a grade of 4.5 [[qd-1175-2021/d14/k1/b]].' },
      { role: 'user' as const, content: 'And how does improving a grade work?' },
    ];
    for (const consented of [false, true]) {
      const llm = new FakeLlmService().replyChat(reply({ refusal: 'no_source' }));
      const { advisor } = advisorFor({ llm, consented });
      await ask(advisor, 'en', messages);
      const sent = llm.chatCalls[0]!.messages;
      expect(sent.map((m) => m.role)).toEqual(consented ? ['user', 'assistant', 'user'] : ['user', 'user']);
      expect(JSON.stringify(sent).includes('MTH00003')).toBe(consented);
    }
  });
});
