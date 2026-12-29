import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { nextTick } from 'vue';
import { useAuth } from '../auth/store.js';
import { user } from '../auth/testing/fixtures.js';
import { useLocale } from '../locale.js';
import { hung, mockApi, restoreMocksAfterCheckingCalls, sentBody, status } from '../testing/fetch.js';
import { setup } from '../testing/signed-in.js';
import AdvisorView from './AdvisorView.vue';
import type { AdvisorAnswer, AdvisorSegment, AiUnavailable, AskBody } from './api.js';
import { GUIDE_MESSAGES } from '../guides/messages.js';
import { ADVISOR_MESSAGES, englishClause } from './messages.js';
import { answerOf, BADGE_EN, CHECKED_ANSWER, CONSENTED, NOT_CONSENTED } from './testing/fixtures.js';

const vi_ = ADVISOR_MESSAGES.vi;
const UNAVAILABLE: AiUnavailable = { statusCode: 503, code: 'ai_unavailable', message: 'AI is unavailable' };
const TOO_MANY_REQUESTS = { statusCode: 429, code: 'too_many_requests', message: 'ThrottlerException: Too Many Requests' };

let wrapper: VueWrapper | undefined;

async function render(routes: Parameters<typeof mockApi>[0] = {}, consent = CONSENTED) {
  const fetch = mockApi({ 'GET /advisor/consent': consent, ...routes });
  const { pinia, router } = await setup('/advisor');
  wrapper = mount(AdvisorView, { global: { plugins: [pinia, router] }, attachTo: document.body });
  await flushPromises();
  return { w: wrapper, fetch, router };
}

const calls = (fetch: ReturnType<typeof mockApi>, key: string) =>
  fetch.mock.calls.filter(([input, init]) => `${init?.method ?? 'GET'} ${String(input).split('/api')[1]}` === key);

async function askQuestion(w: VueWrapper, question: string) {
  await w.get('[data-test="question"]').setValue(question);
  await w.get('form').trigger('submit');
  await flushPromises();
}

const answering = (answer: AdvisorAnswer) => () => Response.json(answer);

function pendingResponse() {
  let finish!: (response: Response) => void;
  const response = new Promise<Response>((resolve) => {
    finish = resolve;
  });
  return { response, finish };
}

describe('AdvisorView (UC-08)', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });
  afterEach(() => {
    wrapper?.unmount();
    wrapper = undefined;
    restoreMocksAfterCheckingCalls();
  });

  describe('consent (step 2, A1, A12)', () => {
    it('asks before the record is used, and shows no question box until the student chooses', async () => {
      const { w, fetch } = await render({}, NOT_CONSENTED);
      expect(w.get('h1').text()).toBe(vi_.title);
      expect(w.get('[data-test="consent"]').text()).toContain(vi_.consentTitle);
      expect(w.get('[data-test="consent"]').text()).toContain('Mã số sinh viên');
      expect(w.find('[data-test="question"]').exists()).toBe(false);
      expect(calls(fetch, 'PUT /advisor/consent')).toHaveLength(0);
    });

    it('records consent on I agree, then opens the conversation using the record', async () => {
      const { w, fetch } = await render({ 'PUT /advisor/consent': CONSENTED }, NOT_CONSENTED);
      await w.get('[data-test="agree"]').trigger('click');
      await flushPromises();
      expect(calls(fetch, 'PUT /advisor/consent')).toHaveLength(1);
      expect(w.find('[data-test="consent"]').exists()).toBe(false);
      expect(w.get('[data-test="mode"]').text()).toContain(vi_.usingRecord);
      expect(w.find('[data-test="general-mode"]').exists()).toBe(false);
      expect(w.find('[data-test="question"]').exists()).toBe(true);
    });

    it('opens general mode on Not now without recording anything, and offers to share later', async () => {
      const { w, fetch } = await render({}, NOT_CONSENTED);
      await w.get('[data-test="not-now"]').trigger('click');
      expect(w.get('[data-test="general-mode"]').text()).toContain(vi_.generalMode);
      expect(w.get('[data-test="toggle-sharing"]').text()).toBe(vi_.shareRecord);
      expect(fetch.mock.calls).toHaveLength(1);
    });

    it('keeps the consent card with an error when saving the choice fails', async () => {
      const { w } = await render({ 'PUT /advisor/consent': status(500) }, NOT_CONSENTED);
      await w.get('[data-test="agree"]').trigger('click');
      await flushPromises();
      expect(w.get('[data-test="consent"] [role="alert"]').text()).toBe(vi_.consentSaveFailed);
      useLocale().set('en');
      await flushPromises();
      expect(w.get('[data-test="consent"] [role="alert"]').text()).toBe(ADVISOR_MESSAGES.en.consentSaveFailed);
    });

    it('withdraws consent on Stop sharing and continues in general mode', async () => {
      const { w, fetch } = await render({ 'DELETE /advisor/consent': NOT_CONSENTED });
      await w.get('[data-test="toggle-sharing"]').trigger('click');
      await flushPromises();
      expect(calls(fetch, 'DELETE /advisor/consent')).toHaveLength(1);
      expect(w.get('[data-test="general-mode"]').text()).toContain(vi_.generalMode);
      expect(w.find('[data-test="consent"]').exists()).toBe(false);
    });

    it('offers a retry when the consent cannot be loaded', async () => {
      const { w } = await render({ 'GET /advisor/consent': status(500) });
      expect(w.get('[role="alert"]').text()).toContain(vi_.consentLoadFailed);
      expect(w.find('[data-test="question"]').exists()).toBe(false);
    });
  });

  describe('the checked answer (steps 4–8)', () => {
    it('sends the question in the UI language and shows facts, quoted passages with citations, the explanation and the badge', async () => {
      const { w, fetch } = await render({ 'POST /advisor/ask': answering(CHECKED_ANSWER) });
      await askQuestion(w, '  Học kỳ sau mình đăng ký được bao nhiêu tín chỉ?  ');
      const body = sentBody(calls(fetch, 'POST /advisor/ask')[0]![1]) as AskBody;
      expect(body).toEqual({ language: 'vi', messages: [{ role: 'user', content: 'Học kỳ sau mình đăng ký được bao nhiêu tín chỉ?' }] });

      const answer = w.get('[data-test="answer"]');
      expect(answer.get('[data-test="run-engine"]').text()).toContain('the cap for your program is 22');
      expect(answer.get('[data-test="run-passage"] blockquote').text()).toContain('tối đa 22 tín chỉ');
      expect(answer.get('[data-test="run-passage"] blockquote').attributes('lang')).toBe('vi');
      expect(answer.get('[data-test="citation"]').text()).toBe('Điều 7.2.b, trang 12');
      expect(answer.get('[data-test="run-explanation"]').text()).toContain(vi_.explanationLabel);
      expect(answer.get('[data-test="badge"]').text()).toBe(BADGE_EN);
      expect(w.get('[data-test="announcement"]').text()).toContain('tối đa 22 tín chỉ');
      expect(w.get('[data-test="announcement"]').text()).toContain(BADGE_EN);
      expect((w.get('[data-test="question"]').element as HTMLTextAreaElement).value).toBe('');
    });

    it('renders every segment as text, never as markup', async () => {
      const hostile = answerOf([
        { kind: 'engine', text: 'CS999 <img src=x onerror=alert(1)> Course', citation: null },
        { kind: 'passage', text: 'Xem <a href="https://evil.example">đây</a> https://facebook.com/x', citation: null },
      ]);
      const { w } = await render({ 'POST /advisor/ask': answering(hostile) });
      await askQuestion(w, 'q');
      const answer = w.get('[data-test="answer"]');
      expect(answer.find('img').exists()).toBe(false);
      expect(answer.find('a').exists()).toBe(false);
      expect(answer.text()).toContain('<img src=x onerror=alert(1)>');
    });

    it('links a guide segment to that guide’s page by its id, with the server’s title as plain text (#418)', async () => {
      const guided = answerOf([
        { kind: 'notice', text: 'no source', citation: null },
        { kind: 'guide', text: 'Hướng dẫn thử <b>đóng học phí</b>', citation: null, guide: { id: 'zz-pay-tuition', version: 2, outOfDate: false } },
        { kind: 'guide', text: 'Hướng dẫn thử xem điểm', citation: null, guide: { id: 'zz-grades', version: 1, outOfDate: true } },
      ]);
      const { w } = await render({ 'POST /advisor/ask': answering(guided) });
      await askQuestion(w, 'Đóng học phí thế nào?');
      const run = w.get('[data-test="run-guide"]');
      expect(run.get('h3').text()).toBe(vi_.guideLabel);
      const link = run.get('[data-test="guide-link"]');
      expect(link.attributes('href')).toBe('/guides/zz-pay-tuition');
      expect(link.text()).toBe('Hướng dẫn thử <b>đóng học phí</b>');
      expect(link.find('b').exists()).toBe(false);
      const [fresh, stale] = run.findAll('li');
      expect(fresh!.find('[data-test="guide-out-of-date"]').exists()).toBe(false);
      expect(stale!.get('[data-test="guide-out-of-date"]').text()).toBe(GUIDE_MESSAGES.vi.outOfDateChip);
    });

    it('leaves a segment of a kind the screen does not know off the screen, the announcement and the history, and says so', async () => {
      const unknown = { kind: 'raw_model_text', text: 'unchecked words', citation: null } as unknown as AdvisorSegment;
      const { w, fetch } = await render({ 'POST /advisor/ask': answering(answerOf([unknown, { kind: 'engine', text: 'fact', citation: null }])) });
      await askQuestion(w, 'q');
      expect(w.get('[data-test="answer"]').text()).not.toContain('unchecked words');
      expect(w.get('[data-test="answer"]').text()).toContain('fact');
      expect(w.get('[data-test="partial"]').text()).toBe(vi_.partial);
      expect(w.get('[data-test="announcement"]').text()).not.toContain('unchecked words');
      await askQuestion(w, 'next');
      const { messages } = sentBody(calls(fetch, 'POST /advisor/ask')[1]![1]) as AskBody;
      expect(messages[1]).toEqual({ role: 'assistant', content: 'fact' });
    });

    it('says the answer was left out when no segment is of a known kind', async () => {
      const unknown = { kind: 'raw_model_text', text: 'unchecked words', citation: null } as unknown as AdvisorSegment;
      const { w } = await render({ 'POST /advisor/ask': answering(answerOf([unknown])) });
      await askQuestion(w, 'q');
      expect(w.get('[data-test="partial"]').text()).toBe(vi_.noCheckedAnswer);
      expect(w.find('[data-test="badge"]').exists()).toBe(false);
      expect(w.get('[data-test="answer"]').text()).not.toContain('unchecked words');
    });

    it('shows no badge when no AI text is shown, here an explanation the checks withheld, and says part of the answer was left out (#749)', async () => {
      const withheld = { kind: 'notice', text: 'The AI explanation did not pass the checks, so it is not shown.', citation: null } as const;
      const { w } = await render({ 'POST /advisor/ask': answering(answerOf([{ kind: 'engine', text: 'fact', citation: null }, withheld], 'partial')) });
      await askQuestion(w, 'q');
      expect(w.get('[data-test="answer"]').text()).toContain(withheld.text);
      expect(w.find('[data-test="badge"]').exists()).toBe(false);
      expect(w.get('[data-test="announcement"]').text()).not.toContain(BADGE_EN);
    });

    it.each([
      ['vi', 'Chưa có câu trả lời đầy đủ. Đây là quy định gần nhất tìm được.', 'Điều 7.2.b'],
      ['en', 'No full answer. This is the closest rule found.', 'Điều 7.2.b'],
    ] as const)('says first that a failed answer is not one, then shows the closest rule and asks again (%s)', async (lang, line, clause) => {
      const passage = CHECKED_ANSWER.segments[1]!;
      const withheld = { kind: 'notice', text: 'The AI explanation did not pass the checks, so it is not shown.', citation: null } as const;
      const answers = [answerOf([passage, withheld], 'replaced'), CHECKED_ANSWER];
      const { w, fetch } = await render({ 'POST /advisor/ask': () => Response.json(answers.shift()) });
      useLocale().set(lang);
      await askQuestion(w, 'the question');
      const card = w.get('[data-test="answer"]');
      expect(card.element.firstElementChild?.textContent).toBe(line);
      expect(card.get('[data-test="citation"]').text()).toContain(clause);
      await card.get('[data-test="ask-again-incomplete"]').trigger('click');
      await flushPromises();
      const asked = calls(fetch, 'POST /advisor/ask').map(([, init]) => (sentBody(init) as AskBody).messages.at(-1)!.content);
      expect(asked).toEqual(['the question', 'the question']);
      expect(w.findAll('[data-test="answer"]')).toHaveLength(1);
      expect(w.find('[data-test="ask-again-incomplete"]').exists()).toBe(false);
    });

    it('cites a clause in the page language when its parts are known, and as printed when they are not', () => {
      expect(englishClause('Điều 7, khoản 1, điểm b')).toBe('Article 7.1.b');
      expect(englishClause('Điều 12')).toBe('Article 12');
      expect(englishClause('Phụ lục 1')).toBeNull();
    });

    it('shows no badge with a refusal', async () => {
      const refusal = { kind: 'notice', text: 'I only answer questions about the HCMUS regulations.', citation: null } as const;
      const { w } = await render({ 'POST /advisor/ask': answering(answerOf([refusal], 'off_topic')) });
      await askQuestion(w, 'q');
      expect(w.find('[data-test="badge"]').exists()).toBe(false);
    });

    it('shows the name the student gave each plan beside its fact, or the plan number when the plan is gone, and never sends a plan name back (#335, #749)', async () => {
      const NAME = 'Synthetic plan name of Lan';
      const fact = { kind: 'engine', text: 'Kiểm tra lộ trình (bộ máy quy tắc): 1 vi phạm, 0 cần xem lại, 0 chưa ghi nhận: mở trang Lộ trình để xem danh sách.', citation: null } as const;
      const plans = [{ number: 1, planId: 'p1' }, { number: 2, planId: 'p-gone' }];
      const { w, fetch } = await render({
        'POST /advisor/ask': answering(answerOf([{ ...fact, plans }])),
        'GET /plans': { plans: [{ id: 'p1', name: NAME }] },
      });
      await askQuestion(w, 'first');
      expect(w.get('[data-test="fact-plans"]').text()).toBe(`${NAME}, ${vi_.planFallback(2)}`);
      expect(w.get('[data-test="run-engine"]').text()).toContain(fact.text);
      await askQuestion(w, 'second');
      const outgoing = calls(fetch, 'POST /advisor/ask').map(([, init]) => JSON.stringify(sentBody(init)));
      expect(outgoing).toHaveLength(2);
      for (const body of outgoing) expect(body).not.toContain(NAME);
      expect(w.get('[data-test="announcement"]').text()).not.toContain(NAME);
      expect(w.get('[data-test="announcement"]').text()).toContain(`${vi_.planFallback(1)}, ${vi_.planFallback(2)}: ${fact.text}`);
    });

    it('shows the plan number when the plans cannot be read', async () => {
      const fact: AdvisorSegment = { kind: 'engine', text: 'Plan check (rule engine): Only in the copy.', citation: null, plans: [{ number: 3, planId: 'p3' }] };
      const error = vi.spyOn(console, 'error').mockImplementation(() => {});
      const { w } = await render({ 'POST /advisor/ask': answering(answerOf([fact])), 'GET /plans': status(500) });
      await askQuestion(w, 'q');
      expect(w.get('[data-test="fact-plans"]').text()).toBe(vi_.planFallback(3));
      expect(error).toHaveBeenCalled();
    });

    it('sends the earlier turns back as the answers’ text on a follow-up', async () => {
      const { w, fetch } = await render({ 'POST /advisor/ask': answering(CHECKED_ANSWER) });
      await askQuestion(w, 'first');
      await askQuestion(w, 'second');
      const { messages } = sentBody(calls(fetch, 'POST /advisor/ask')[1]![1]) as AskBody;
      expect(messages.map((m) => m.role)).toEqual(['user', 'assistant', 'user']);
      expect(messages[1]!.content).toContain('tối đa 22 tín chỉ');
      expect(messages[2]!.content).toBe('second');
      expect(w.findAll('[data-test="turn"]')).toHaveLength(2);
    });

    it('asks in English when the UI is in English', async () => {
      const { w, fetch } = await render({ 'POST /advisor/ask': answering(CHECKED_ANSWER) });
      useLocale().set('en');
      await nextTick();
      await askQuestion(w, 'How many credits?');
      expect((sentBody(calls(fetch, 'POST /advisor/ask')[0]![1]) as AskBody).language).toBe('en');
      expect(w.get('[data-test="citation"]').text()).toBe('Điều 7.2.b, page 12');
    });

    it('lets the student pick an example question to edit before sending', async () => {
      const { w, fetch } = await render();
      await w.get('[data-test="example"]').trigger('click');
      expect((w.get('[data-test="question"]').element as HTMLTextAreaElement).value).toBe(vi_.examplesWithRecord[0]);
      expect(calls(fetch, 'POST /advisor/ask')).toHaveLength(0);
      expect(w.get('[data-test="send"]').attributes('aria-label')).toBe(vi_.send);
    });

    it('offers only examples that the current mode can answer', async () => {
      const { w } = await render({ 'DELETE /advisor/consent': NOT_CONSENTED });
      const shown = () => w.findAll('[data-test="example"] .ask-text').map((example) => example.text());
      expect(shown()).toEqual(vi_.examplesWithRecord);
      await w.get('[data-test="toggle-sharing"]').trigger('click');
      await flushPromises();
      expect(shown()).toEqual(vi_.examplesInGeneral);
    });

    it('opens one quoted clause at a time from its source chip and closes it again', async () => {
      const { w } = await render({ 'POST /advisor/ask': answering(CHECKED_ANSWER) });
      await askQuestion(w, 'q');
      const clause = () => w.get<HTMLElement>('[data-test="clause"]').element.style.display;
      expect(clause()).toBe('none');
      await w.get('[data-test="source"]').trigger('click');
      expect(clause()).not.toBe('none');
      expect(w.get('[data-test="source"]').attributes('aria-expanded')).toBe('true');
      await w.get('[data-test="clause-close"]').trigger('click');
      expect(clause()).toBe('none');
      expect(document.activeElement).toBe(w.get('[data-test="source"]').element);
    });

    it('names each quoted document once and opens the regulation at the quoted page', async () => {
      const clause = (id: string, label: string, page: number, document = 'QĐ 1175/QĐ-KHTN'): AdvisorSegment => ({ kind: 'passage', text: `Text of ${label}`, citation: { id, label, document, pages: [page] } });
      const quoted = answerOf([clause('qd-1175-2021/d7/k2/b', 'Điều 7', 6), clause('qd-1175-2021/d16/k1', 'Điều 16', 13), clause('so-tay-2024-2025/p1', 'Mục 1', 3, 'Sổ tay SV')]);
      const { w } = await render({ 'POST /advisor/ask': answering(quoted) });
      await askQuestion(w, 'q');
      expect(w.findAll('[data-test="run-passage"] h3').map((h) => h.text())).toEqual([vi_.passageLabel('QĐ 1175/QĐ-KHTN'), vi_.passageLabel('Sổ tay SV')]);
      expect(w.get('[data-test="answer"]').text().split('QĐ 1175/QĐ-KHTN')).toHaveLength(2);
      const [first, second, handbook] = w.findAll('[data-test="citation"]');
      expect(first!.attributes('href')).toMatch(/\.pdf#page=6$/);
      expect(second!.attributes('href')).toMatch(/\.pdf#page=13$/);
      expect(handbook!.attributes('href')).toBeUndefined();
    });

    it('sends on Enter but not on Shift+Enter or while an input method is composing', async () => {
      const { w, fetch } = await render({ 'POST /advisor/ask': answering(CHECKED_ANSWER) });
      const box = w.get('[data-test="question"]');
      await box.setValue('q');
      await box.trigger('keydown', { key: 'Enter', shiftKey: true });
      await box.trigger('keydown', { key: 'Enter', isComposing: true });
      await flushPromises();
      expect(calls(fetch, 'POST /advisor/ask')).toHaveLength(0);
      await box.trigger('keydown', { key: 'Enter' });
      await flushPromises();
      expect(calls(fetch, 'POST /advisor/ask')).toHaveLength(1);
    });
  });

  describe('while the answer is checked (step 6, A5)', () => {
    it('shows the progress state, and Stop marks the answer Stopped', async () => {
      const { w } = await render({ 'POST /advisor/ask': hung });
      await askQuestion(w, 'q');
      expect(w.get('[data-test="checking"]').text()).toContain(vi_.checking);
      expect(w.find('[data-test="answer"]').exists()).toBe(false);
      expect(w.find('[data-test="send"]').exists()).toBe(false);
      await w.get('[data-test="stop"]').trigger('click');
      await flushPromises();
      expect(w.get('[data-test="stopped"]').text()).toContain(vi_.stopped);
      expect(w.find('[data-test="failure"]').exists()).toBe(false);
    });
  });

  describe('a second click where Send was', () => {
    it('does not stop the answer it just asked for, while one click or the keyboard still does', async () => {
      const { w } = await render({ 'POST /advisor/ask': hung });
      await askQuestion(w, 'q');
      const stop = w.get('[data-test="stop"]').element;
      stop.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 2 }));
      await flushPromises();
      expect(w.find('[data-test="checking"]').exists()).toBe(true);
      await w.get('[data-test="stop"]').trigger('click');
      await flushPromises();
      expect(w.find('[data-test="stopped"]').exists()).toBe(true);
    });
  });

  describe('a question longer than the server takes once it has normalised it', () => {
    const tooLong = `q${'…'.repeat(700)}`;

    it('says so before sending, and sends nothing', async () => {
      const { w, fetch } = await render();
      const box = w.get('[data-test="question"]');
      await box.setValue(tooLong);
      await box.trigger('keydown', { key: 'Enter' });
      await w.get('form').trigger('submit');
      await flushPromises();
      expect(calls(fetch, 'POST /advisor/ask')).toHaveLength(0);
      expect(w.get('[data-test="too-long"]').text()).toBe(vi_.tooLong);
      expect(w.get('[data-test="count"]').text()).toBe(vi_.count(2101, 2000));
      expect(box.attributes('aria-invalid')).toBe('true');
      expect(w.get('[data-test="send"]').attributes('disabled')).toBeDefined();
    });
  });

  describe('the character count', () => {
    it('shows that the box is full of Vietnamese typed with separate accent marks', async () => {
      const { w } = await render();
      await w.get('[data-test="question"]').setValue('ế'.normalize('NFD').repeat(666) + 'ab');
      expect(w.get('[data-test="count"]').text()).toBe(vi_.count(2000, 2000));
    });

    it('stands apart from the hint before it', async () => {
      const { w } = await render();
      await w.get('[data-test="question"]').setValue('a'.repeat(1900));
      expect(w.get('#advisor-caution').text()).toContain(` ${vi_.count(1900, 2000)}`);
    });
  });

  describe('consent changed in another tab', () => {
    it.each([
      ['withdrawn', CONSENTED, NOT_CONSENTED, 'general-mode', 'mode'],
      ['granted', NOT_CONSENTED, CONSENTED, 'mode', 'general-mode'],
    ])('says what the last answer could see when it was %s', async (_change, before, after, shown, gone) => {
      let consent = before;
      const { w } = await render({
        'GET /advisor/consent': () => Response.json(consent),
        'POST /advisor/ask': answering(CHECKED_ANSWER),
      });
      if (before === NOT_CONSENTED) await w.get('[data-test="not-now"]').trigger('click');
      consent = after;
      await askQuestion(w, 'q');
      expect(w.find(`[data-test="${shown}"]`).exists()).toBe(true);
      expect(w.find(`[data-test="${gone}"]`).exists()).toBe(false);
      expect(w.find('[data-test="answer"]').exists()).toBe(true);
    });
  });

  describe('when the AI cannot answer (A2, A3, A4)', () => {
    it('keeps the question in the conversation and shows the failure and the manual path where the answer would be on a 503', async () => {
      const { w } = await render({ 'POST /advisor/ask': status(503, UNAVAILABLE) });
      await askQuestion(w, 'Điều kiện tốt nghiệp là gì?');
      expect((w.get('[data-test="question"]').element as HTMLTextAreaElement).value).toBe('');
      const turn = w.get('[data-test="turn"]');
      expect(turn.get('h2').text()).toContain('Điều kiện tốt nghiệp là gì?');
      const failure = turn.get('[data-test="failure"]');
      expect(failure.find('[data-test="ask-again"]').exists()).toBe(true);
      expect(failure.text()).toContain(vi_.unavailableTitle);
      expect(failure.get('[data-test="manual-guides"]').attributes('href')).toBe('/guides');
      expect(failure.get('[data-test="manual-explorer"]').attributes('href')).toBe('/explorer');
    });

    it('says when the daily limit is reached, keeping the question', async () => {
      const { w } = await render({ 'POST /advisor/ask': status(503, { ...UNAVAILABLE, message: 'ZZ limit', reason: 'daily_limit' }) });
      await askQuestion(w, 'q');
      expect(w.get('[data-test="failure"]').attributes('data-failure')).toBe('daily_limit');
      expect(w.get('[data-test="failure"]').text()).toContain(vi_.dailyLimitTitle);
      expect(w.get('[data-test="turn"] h2').text()).toContain('q');
    });

    it('says how long to wait after too many questions in a short time, keeping the question (#639)', async () => {
      const { w } = await render({ 'POST /advisor/ask': () => Response.json(TOO_MANY_REQUESTS, { status: 429, headers: { 'Retry-After': '9' } }) });
      await askQuestion(w, 'q');
      const failure = w.get('[data-test="failure"]');
      expect(failure.attributes('data-failure')).toBe('rate_limited');
      expect(failure.text()).toContain(vi_.rateLimitedTitle);
      expect(failure.text()).toContain('Đợi 9 giây rồi hỏi lại.');
      expect(failure.text()).not.toContain(vi_.dailyLimitTitle);
      expect(w.get('[data-test="turn"] h2').text()).toContain('q');
    });

    it('waits the limit’s whole window when the refusal names no wait it can read', async () => {
      const { w } = await render({ 'POST /advisor/ask': status(429, TOO_MANY_REQUESTS) });
      useLocale().set('en');
      await nextTick();
      await askQuestion(w, 'q');
      expect(w.get('[data-test="failure"]').text()).toContain('Wait 15 seconds, then ask again.');
    });

    it('offers Ask again after any other failure, and it sends the kept question', async () => {
      let attempt = 0;
      const { w, fetch } = await render({ 'POST /advisor/ask': () => (attempt++ ? Response.json(CHECKED_ANSWER) : new Response(null, { status: 500 })) });
      await askQuestion(w, 'q');
      expect(w.get('[data-test="failure"]').text()).toContain(vi_.failedTitle);
      await w.get('[data-test="ask-again"]').trigger('click');
      await flushPromises();
      expect(calls(fetch, 'POST /advisor/ask')).toHaveLength(2);
      expect(w.find('[data-test="failure"]').exists()).toBe(false);
      expect(w.findAll('[data-test="turn"]')).toHaveLength(1);
      expect(w.find('[data-test="answer"]').exists()).toBe(true);
    });

    it('asks an earlier failed question again in its place, with only the answers before it, and leaves the draft alone', async () => {
      let attempt = 0;
      const { w, fetch } = await render({ 'POST /advisor/ask': () => (attempt++ === 1 ? new Response(null, { status: 500 }) : Response.json(CHECKED_ANSWER)) });
      await askQuestion(w, 'first');
      await askQuestion(w, 'second');
      await askQuestion(w, 'third');
      await w.get('[data-test="question"]').setValue('draft');
      await w.get('[data-test="ask-again"]').trigger('click');
      await flushPromises();
      const { messages } = sentBody(calls(fetch, 'POST /advisor/ask')[3]![1]) as AskBody;
      expect(messages.filter((message) => message.role === 'user').map((message) => message.content)).toEqual(['first', 'second']);
      expect(w.findAll('[data-test="turn"] h2').map((h) => h.text().replace(`${vi_.youAsked}: `, ''))).toEqual(['first', 'second', 'third']);
      expect((w.get('[data-test="question"]').element as HTMLTextAreaElement).value).toBe('draft');
    });

    it('leads to the course the question names', async () => {
      const { w } = await render({ 'POST /advisor/ask': status(503, UNAVAILABLE) });
      await askQuestion(w, 'cs251 mấy tín chỉ?');
      const link = w.get('[data-test="manual-explorer"]');
      expect(link.attributes('href')).toBe('/explorer?course=CS251');
      expect(link.text()).toBe(vi_.openCourse('CS251'));
    });
  });

  it('answers a record question without consent with a button that gives it and puts the question back (A1, #376)', async () => {
    const needsConsent = answerOf([{ kind: 'notice', text: 'needs consent', citation: null }], 'needs_consent');
    const { w, fetch } = await render({ 'POST /advisor/ask': answering(needsConsent), 'PUT /advisor/consent': CONSENTED }, NOT_CONSENTED);
    await w.get('[data-test="not-now"]').trigger('click');
    await askQuestion(w, 'Lộ trình của mình có lỗi gì không?');
    await w.get('[data-test="share-from-answer"]').trigger('click');
    await flushPromises();
    expect(calls(fetch, 'PUT /advisor/consent')).toHaveLength(1);
    expect(w.get('[data-test="mode"]').text()).toContain(vi_.usingRecord);
    expect((w.get('[data-test="question"]').element as HTMLTextAreaElement).value).toBe('Lộ trình của mình có lỗi gì không?');
  });

  it('clears the conversation and the draft on sign-out, without asking the server while signed out', async () => {
    const { w, fetch } = await render({ 'POST /advisor/ask': answering(CHECKED_ANSWER) });
    await askQuestion(w, 'private');
    await w.get('[data-test="question"]').setValue('draft');
    const errors = vi.spyOn(console, 'error');
    const auth = useAuth();
    auth.clear();
    await flushPromises();
    expect(calls(fetch, 'GET /advisor/consent')).toHaveLength(2);
    expect(errors).not.toHaveBeenCalled();
    auth.token = 'zz-token';
    auth.user = user();
    await flushPromises();
    expect(w.findAll('[data-test="turn"]')).toHaveLength(0);
    expect((w.get('[data-test="question"]').element as HTMLTextAreaElement).value).toBe('');
  });

  it('starts a new conversation on request, and when another student signs in', async () => {
    const { w } = await render({ 'POST /advisor/ask': answering(CHECKED_ANSWER) });
    await askQuestion(w, 'q');
    await w.get('[data-test="new-conversation"]').trigger('click');
    expect(w.findAll('[data-test="turn"]')).toHaveLength(0);

    await askQuestion(w, 'private');
    await w.get('[data-test="question"]').setValue('draft');
    useAuth().user = { ...user(), id: 'zz-other-user' };
    await flushPromises();
    expect(w.findAll('[data-test="turn"]')).toHaveLength(0);
    expect((w.get('[data-test="question"]').element as HTMLTextAreaElement).value).toBe('');
  });

  it('restores General conversations and drafts, sending only the selected conversation history', async () => {
    const { w, fetch } = await render({ 'POST /advisor/ask': answering(CHECKED_ANSWER) }, NOT_CONSENTED);
    await w.get('[data-test="not-now"]').trigger('click');
    const browserStorage = vi.spyOn(Storage.prototype, 'setItem');
    await askQuestion(w, 'First regulations question');
    await w.get('[data-test="question"]').setValue('First draft');
    await w.get('[data-test="new-conversation"]').trigger('click');
    await askQuestion(w, 'Second regulations question');
    let messages = (sentBody(calls(fetch, 'POST /advisor/ask')[1]![1]) as AskBody).messages;
    expect(messages).toEqual([{ role: 'user', content: 'Second regulations question' }]);

    const list = w.findAll('[data-test="conversation"]');
    expect(list).toHaveLength(2);
    const [first, second] = list;
    expect(first!.text()).toBe('First regulations question');
    expect(second!.attributes('aria-current')).toBe('true');
    await first!.trigger('click');
    expect(first!.attributes('aria-current')).toBe('true');
    expect(w.get('[data-test="turn"]').text()).toContain('First regulations question');
    expect(w.findAll('[data-test="turn"]')).toHaveLength(1);
    expect(w.find('[data-test="answer"]').exists()).toBe(true);
    expect((w.get('[data-test="question"]').element as HTMLTextAreaElement).value).toBe('First draft');
    await askQuestion(w, 'First follow-up');
    messages = (sentBody(calls(fetch, 'POST /advisor/ask')[2]![1]) as AskBody).messages;
    expect(messages.filter((message) => message.role === 'user').map((message) => message.content)).toEqual(['First regulations question', 'First follow-up']);
    expect(browserStorage).not.toHaveBeenCalled();
  });

  it('keeps the five most recently started conversations and describes the limit on New conversation', async () => {
    const { w } = await render({ 'POST /advisor/ask': answering(CHECKED_ANSWER) });
    for (let n = 1; n <= 5; n++) {
      if (n > 1) await w.get('[data-test="new-conversation"]').trigger('click');
      await askQuestion(w, `Question ${n}`);
      const describedBy = w.get('[data-test="new-conversation"]').attributes('aria-describedby');
      if (n < 5) expect(describedBy).toBeUndefined();
      else expect(document.getElementById(describedBy!)?.textContent?.trim()).toBe(vi_.conversationLimit);
    }

    await w.get('[data-test="new-conversation"]').trigger('click');
    await askQuestion(w, 'Question 6');

    expect(w.findAll('[data-test="conversation"]').map((item) => item.text())).toEqual(['Question 2', 'Question 3', 'Question 4', 'Question 5', 'Question 6']);
  });

  it('reopens the blank conversation instead of evicting an answered one when New conversation is pressed again', async () => {
    const { w } = await render({ 'POST /advisor/ask': answering(CHECKED_ANSWER) });
    for (let n = 1; n <= 5; n++) {
      if (n > 1) await w.get('[data-test="new-conversation"]').trigger('click');
      await askQuestion(w, `Question ${n}`);
    }

    await w.get('[data-test="new-conversation"]').trigger('click');
    await w.get('[data-test="new-conversation"]').trigger('click');
    await w.get('[data-test="new-conversation"]').trigger('click');

    const titles = w.findAll('[data-test="conversation"]').map((item) => item.text());
    expect(titles.slice(0, 4)).toEqual(['Question 2', 'Question 3', 'Question 4', 'Question 5']);
    expect(titles).toHaveLength(5);
    expect(w.findAll('[data-test="turn"]')).toHaveLength(0);
  });

  it('locks the examples while a consent change is in flight', async () => {
    const { w } = await render({ 'PUT /advisor/consent': hung }, NOT_CONSENTED);
    await w.get('[data-test="not-now"]').trigger('click');
    await w.get('[data-test="toggle-sharing"]').trigger('click');
    expect(w.findAll('[data-test="example"]').every((button) => button.attributes('aria-disabled') === 'true')).toBe(true);
    await w.get('[data-test="example"]').trigger('click');
    expect((w.get('[data-test="question"]').element as HTMLTextAreaElement).value).toBe('');
  });

  it('locks Ask again while a consent change is in flight', async () => {
    const pendingConsent = pendingResponse();
    const { w } = await render({ 'POST /advisor/ask': status(500), 'PUT /advisor/consent': () => pendingConsent.response }, NOT_CONSENTED);
    await w.get('[data-test="not-now"]').trigger('click');
    await askQuestion(w, 'Failed question');
    expect(w.get('[data-test="ask-again"]').attributes()).not.toHaveProperty('aria-disabled');

    await w.get('[data-test="toggle-sharing"]').trigger('click');
    expect(w.get('[data-test="ask-again"]').attributes()).toHaveProperty('aria-disabled', 'true');

    pendingConsent.finish(Response.json(CONSENTED));
    await flushPromises();
    expect(w.get('[data-test="ask-again"]').attributes()).not.toHaveProperty('disabled');
    expect(w.get('[data-test="ask-again"]').attributes()).not.toHaveProperty('aria-disabled');
  });

  it('discards inactive conversations even if the original account immediately returns', async () => {
    const { w } = await render({ 'POST /advisor/ask': answering(CHECKED_ANSWER) });
    await askQuestion(w, 'First account question');
    await w.get('[data-test="new-conversation"]').trigger('click');
    await askQuestion(w, 'Another first account question');
    const auth = useAuth();
    auth.user = { ...user(), id: 'zz-other-user' };
    auth.user = user();
    await flushPromises();

    expect(w.findAll('[data-test="turn"]')).toHaveLength(0);
    expect(w.findAll('[data-test="conversation"]')).toHaveLength(0);
    expect(w.text()).not.toContain('First account question');
  });

  it('forgets the plan names of the account that signed out', async () => {
    const NAME = 'Synthetic plan of the first account';
    const fact: AdvisorSegment = { kind: 'engine', text: 'Plan check (rule engine): synthetic.', citation: null, plans: [{ number: 1, planId: 'p1' }] };
    let reads = 0;
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { w } = await render({
      'POST /advisor/ask': answering(answerOf([fact])),
      'GET /plans': () => (reads++ === 0 ? Response.json({ plans: [{ id: 'p1', name: NAME }] }) : status(500)),
    });
    await askQuestion(w, 'q');
    expect(w.get('[data-test="fact-plans"]').text()).toBe(NAME);
    useAuth().user = { ...user(), id: 'zz-other-user' };
    await flushPromises();
    await askQuestion(w, 'q');
    expect(w.get('[data-test="fact-plans"]').text()).toBe(ADVISOR_MESSAGES.vi.planFallback(1));
  });

  it('clears every conversation on withdrawal and ignores a personal reply that arrives afterward', async () => {
    const replacement = answerOf([{ kind: 'notice', text: 'Late personal reply', citation: null }]);
    const lateReply = pendingResponse();
    let requestCount = 0;
    const { w, fetch } = await render({
      'POST /advisor/ask': () => (++requestCount === 2 ? lateReply.response : Response.json(CHECKED_ANSWER)),
      'DELETE /advisor/consent': NOT_CONSENTED,
    });
    await askQuestion(w, 'First personal question');
    await w.get('[data-test="new-conversation"]').trigger('click');
    await askQuestion(w, 'Pending personal question');
    expect(w.get('[data-test="new-conversation"]').attributes()).toHaveProperty('aria-disabled', 'true');
    expect(w.findAll('[data-test="conversation"]').every((button) => button.attributes('aria-disabled') === 'true')).toBe(true);

    await w.get('[data-test="toggle-sharing"]').trigger('click');
    await flushPromises();
    expect(calls(fetch, 'DELETE /advisor/consent')).toHaveLength(1);
    expect(calls(fetch, 'POST /advisor/ask')[1]![1]?.signal?.aborted).toBe(true);
    lateReply.finish(Response.json(replacement));
    await flushPromises();

    expect(w.find('[data-test="general-mode"]').exists()).toBe(true);
    expect(w.findAll('[data-test="conversation"]')).toHaveLength(0);
    expect(w.findAll('[data-test="turn"]')).toHaveLength(0);
    expect(w.get('[data-test="announcement"]').text()).toBe('');
    expect((w.get('[data-test="question"]').element as HTMLTextAreaElement).value).toBe('');
    expect(w.text()).not.toContain('personal question');
    await askQuestion(w, 'New General question');
    const { messages } = sentBody(calls(fetch, 'POST /advisor/ask')[2]![1]) as AskBody;
    expect(messages).toEqual([{ role: 'user', content: 'New General question' }]);
  });

  it('does not reuse a consent response or question from a previous account', async () => {
    const needsConsent = answerOf([{ kind: 'notice', text: 'needs consent', citation: null }], 'needs_consent');
    const lateConsent = pendingResponse();
    const { w } = await render({ 'POST /advisor/ask': answering(needsConsent), 'PUT /advisor/consent': () => lateConsent.response }, NOT_CONSENTED);
    await w.get('[data-test="not-now"]').trigger('click');
    await askQuestion(w, 'Can you check my record?');
    await w.get('[data-test="share-from-answer"]').trigger('click');
    useAuth().user = { ...user(), id: 'zz-other-user' };
    await flushPromises();

    lateConsent.finish(Response.json(CONSENTED));
    await flushPromises();
    expect(w.find('[data-test="mode"]').exists()).toBe(false);
    await w.get('[data-test="not-now"]').trigger('click');
    expect(w.find('[data-test="general-mode"]').exists()).toBe(true);
    expect((w.get('[data-test="question"]').element as HTMLTextAreaElement).value).toBe('');
  });
});
