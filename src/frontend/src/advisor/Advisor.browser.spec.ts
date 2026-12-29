import { mount, type VueWrapper } from '@vue/test-utils';
import { createPinia } from 'pinia';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import '../styles.css';
import type { Theme } from '../shell/theme.js';
import { textContrast } from '../testing/contrast.js';
import { hung, mockApi, status } from '../testing/fetch.js';
import { focused, pressEnterOn } from '../testing/focus.js';
import { setup } from '../testing/signed-in.js';
import AdvisorView from './AdvisorView.vue';
import AnswerCard from './AnswerCard.vue';
import { ADVISOR_LIMITS, type AdvisorAnswer } from './api.js';
import { answerOf, CHECKED_ANSWER, CONSENTED, NOT_CONSENTED, QUOTED_TABLE_AND_FORMULA } from './testing/fixtures.js';

const THEMES: readonly Theme[] = ['light', 'dark'];
const TEXT_CONTRAST_MIN = 4.5;
const WIDTHS = [360, 768, 1280];
const HEIGHT = 800;
const PIXEL_TOLERANCE = 1;
const PAGE_PADDING = 32;
const CONVERSATION_PREVIEW_MAX_PX = 72;
const LONG_PASTED_WORD = `https://forms.example.com/${'DangKyHocPhan'.repeat(20)}`;

let wrapper: VueWrapper | undefined;

afterEach(() => {
  wrapper?.unmount();
  wrapper = undefined;
  delete document.documentElement.dataset.theme;
  document.body.style.background = '';
});

function showAnswer(answer: AdvisorAnswer): void {
  wrapper = mount(AnswerCard, { props: { answer, sharing: false, planNames: new Map() }, attachTo: document.body, global: { plugins: [createPinia()] } });
}

const openClause = (index = 0) => wrapper!.findAll('[data-test="source"]')[index]!.trigger('click');

describe('the advisor answer (UC-08 usability)', () => {
  it.each(THEMES)('keeps every source label, quote, citation, explanation and the badge at 4.5:1 (%s)', (theme) => {
    document.documentElement.dataset.theme = theme;
    document.body.style.background = 'var(--bg)';
    showAnswer(answerOf([...CHECKED_ANSWER.segments, ...QUOTED_TABLE_AND_FORMULA.segments]));
    for (const selector of ['.source', '.facts li', 'blockquote p', 'blockquote th', 'blockquote td', 'blockquote mi', 'figcaption', '.explanation p', '.badge']) {
      const shown = wrapper!.findAll(selector);
      expect(shown.length, selector).toBeGreaterThan(0);
      for (const el of shown) expect(textContrast(el.element), `${selector} in ${theme}`).toBeGreaterThanOrEqual(TEXT_CONTRAST_MIN);
    }
  });

  it.each(WIDTHS)('shows all columns of a quoted table without breaking a class hour inside the time at %i px', async (width) => {
    await page.viewport(width - PAGE_PADDING, HEIGHT);
    showAnswer(QUOTED_TABLE_AND_FORMULA);
    await openClause();
    const table = wrapper!.get('.table-wrap').element;
    expect(table.scrollWidth).toBeLessThanOrEqual(table.clientWidth);
    const lastWord = wrapper!.get('td:nth-child(3) span:last-child');
    expect(lastWord.text()).toBe(':18g00-18g50');
    expect(lastWord.element.getClientRects()).toHaveLength(1);
  });

  it.each(WIDTHS)('shows a quoted table in columns and the formula as a fraction, and keeps the page width at %i px', async (width) => {
    await page.viewport(width, HEIGHT);
    showAnswer(QUOTED_TABLE_AND_FORMULA);
    await openClause();
    const box = (selector: string) => wrapper!.get(selector).element.getBoundingClientRect();
    expect(box('td:nth-child(2)').left).toBeGreaterThanOrEqual(box('td:first-child').right);
    expect(box('th:nth-child(2)').left).toBe(box('td:nth-child(2)').left);
    await openClause(1);
    expect(box('mfrac > :last-child').top).toBeGreaterThanOrEqual(box('mfrac > :first-child').bottom);
    expect(box('munderover > :last-child').bottom).toBeLessThanOrEqual(box('munderover > :first-child').top + PIXEL_TOLERANCE);
    expect(box('math > mi').top).toBeGreaterThan(box('mfrac').top);
    expect(box('math > mi').bottom).toBeLessThan(box('mfrac').bottom);
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(width);
  });
});

describe('the advisor text box (UC-08 usability)', () => {
  it.each(WIDTHS)('keeps Send a square tap target next to the box at %i px', async (width) => {
    await page.viewport(width, HEIGHT);
    mockApi({ 'GET /advisor/consent': CONSENTED });
    const { pinia, router } = await setup('/advisor');
    wrapper = mount(AdvisorView, { attachTo: document.body, global: { plugins: [pinia, router] } });
    await expect.poll(() => wrapper!.find('[data-test="send"]').exists()).toBe(true);
    const send = wrapper.get('[data-test="send"]').element.getBoundingClientRect();
    const box = wrapper.get('[data-test="question"]').element.getBoundingClientRect();
    expect(send.width).toBe(send.height);
    expect(send.bottom).toBe(box.bottom);
  });

  it.each(WIDTHS)('wraps a long pasted word inside the box, which grows, and keeps the page width at %i px', async (width) => {
    await page.viewport(width, HEIGHT);
    mockApi({ 'GET /advisor/consent': CONSENTED });
    const { pinia, router } = await setup('/advisor');
    wrapper = mount(AdvisorView, { attachTo: document.body, global: { plugins: [pinia, router] } });
    await expect.poll(() => wrapper!.find('[data-test="question"]').exists()).toBe(true);
    const box = wrapper.get('[data-test="question"]').element;
    const emptyHeight = box.getBoundingClientRect().height;
    await wrapper.get('[data-test="question"]').setValue(LONG_PASTED_WORD);
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(width);
    expect(box.getBoundingClientRect().height).toBeGreaterThan(emptyHeight);
  });
});

describe('the consent page of the advisor', () => {
  it('starts its title at the top on a phone, with no room for the chat controls', async () => {
    await page.viewport(360, HEIGHT);
    mockApi({ 'GET /advisor/consent': NOT_CONSENTED });
    const { pinia, router } = await setup('/advisor');
    wrapper = mount(AdvisorView, { attachTo: document.body, global: { plugins: [pinia, router] } });
    await expect.poll(() => wrapper!.find('.consent-stage').exists()).toBe(true);
    const head = wrapper.get('.page-head').element.getBoundingClientRect();
    expect(head.height).toBeLessThanOrEqual(48);
  });
});

describe('the advisor in a real browser: where focus goes when a control removes itself (APG dialog pattern, note 2)', () => {
  afterEach(() => vi.restoreAllMocks());

  async function render(routes: Parameters<typeof mockApi>[0], selector: string) {
    mockApi(routes);
    const { pinia, router } = await setup('/advisor');
    wrapper = mount(AdvisorView, { attachTo: document.body, global: { plugins: [pinia, router] } });
    await expect.poll(() => wrapper!.find(selector).exists()).toBe(true);
    return wrapper;
  }

  async function ask(w: VueWrapper, question: string) {
    await w.get('[data-test="question"]').setValue(question);
    await pressEnterOn(w.get('[data-test="question"]').element);
  }

  it.each(['agree', 'not-now'])('moves focus to the question box after "%s" on the consent card', async (choice) => {
    const w = await render({ 'GET /advisor/consent': NOT_CONSENTED, 'PUT /advisor/consent': CONSENTED }, `[data-test="${choice}"]`);
    await pressEnterOn(w.get(`[data-test="${choice}"]`).element);
    await expect.poll(() => w.find('[data-test="consent"]').exists()).toBe(false);
    await expect.poll(focused).toBe('question');
  });

  it('moves focus to the page heading after trying the consent again', async () => {
    let attempt = 0;
    const w = await render({ 'GET /advisor/consent': () => (attempt++ ? Response.json(CONSENTED) : status(500)()) }, '.load-failed button');
    await pressEnterOn(w.get('.load-failed button').element);
    await expect.poll(() => w.find('[data-test="question"]').exists()).toBe(true);
    await expect.poll(focused).toBe('h1');
  });

  it('moves focus between "Share my record" and "Stop sharing my record"', async () => {
    const w = await render({ 'GET /advisor/consent': CONSENTED, 'DELETE /advisor/consent': NOT_CONSENTED, 'PUT /advisor/consent': CONSENTED }, '[data-test="toggle-sharing"]');
    await pressEnterOn(w.get('[data-test="toggle-sharing"]').element);
    await expect.poll(() => w.find('[data-test="general-mode"]').exists()).toBe(true);
    await expect.poll(focused).toBe('toggle-sharing');
    expect(document.activeElement!.closest('[data-test="general-mode"]')).not.toBeNull();
    await userEvent.keyboard('{Enter}');
    await expect.poll(() => w.find('[data-test="general-mode"]').exists()).toBe(false);
    await expect.poll(focused).toBe('toggle-sharing');
    expect(document.activeElement!.closest('[data-test="mode"]')).not.toBeNull();
  });

  it.each(WIDTHS)('starts and restores a conversation by keyboard at %i px', async (width) => {
    await page.viewport(width, HEIGHT);
    const w = await render({ 'GET /advisor/consent': CONSENTED, 'POST /advisor/ask': () => Response.json(CHECKED_ANSWER) }, '[data-test="question"]');
    const question = 'A long question about the regulations and the curriculum '.repeat(12).trim();
    await ask(w, question);
    await expect.poll(() => w.find('[data-test="new-conversation"]:enabled').exists()).toBe(true);
    await pressEnterOn(w.get('[data-test="new-conversation"]').element);
    await expect.poll(() => w.find('[data-test="turn"]').exists()).toBe(false);
    await expect.poll(focused).toBe('question');

    await pressEnterOn(w.get('[data-test="history"]').element);
    await expect.poll(() => w.get('[data-test="history"]').attributes('aria-expanded')).toBe('true');
    const first = w.findAll('[data-test="conversation"]')[0]!;
    expect(first.element.getBoundingClientRect().left).toBeGreaterThanOrEqual(0);
    expect(first.element.getBoundingClientRect().right).toBeLessThanOrEqual(width);
    expect(first.element.getBoundingClientRect().height).toBeGreaterThanOrEqual(48);
    await pressEnterOn(first.element);
    await expect.poll(() => w.find('[data-test="answer"]').exists()).toBe(true);
    await expect.poll(focused).toBe('question');
    expect(first.attributes('aria-current')).toBe('true');
  });

  it.each(WIDTHS)('bounds the preview of a maximum-length question at %i px and exposes its full name', async (width) => {
    await page.viewport(width, HEIGHT);
    const w = await render({ 'GET /advisor/consent': CONSENTED, 'POST /advisor/ask': () => Response.json(CHECKED_ANSWER) }, '[data-test="question"]');
    const words = 'Please explain how the course load relates to the study plan. ';
    const limit = ADVISOR_LIMITS.questionLength;
    const question = words.repeat(Math.ceil(limit / words.length)).slice(0, limit - 1) + '?';
    await ask(w, question);
    await expect.poll(() => w.find('[data-test="new-conversation"]:enabled').exists()).toBe(true);
    await pressEnterOn(w.get('[data-test="new-conversation"]').element);

    await pressEnterOn(w.get('[data-test="history"]').element);
    const preview = page.getByRole('button', { name: question, exact: true });
    await expect.element(preview).toBeEnabled();
    expect(preview.element().getBoundingClientRect().height).toBeLessThanOrEqual(CONVERSATION_PREVIEW_MAX_PX);
  });

  it('moves focus to the question box after "Ask again"', async () => {
    let attempt = 0;
    const w = await render({ 'GET /advisor/consent': CONSENTED, 'POST /advisor/ask': () => (attempt++ ? Response.json(CHECKED_ANSWER) : status(500)()) }, '[data-test="question"]');
    await ask(w, 'q');
    await expect.poll(() => w.find('[data-test="ask-again"]').exists()).toBe(true);
    await pressEnterOn(w.get('[data-test="ask-again"]').element);
    await expect.poll(() => w.find('[data-test="failure"]').exists()).toBe(false);
    await expect.poll(focused).toBe('question');
  });

  it('moves focus to the question box after Send and after Stop', async () => {
    const w = await render({ 'GET /advisor/consent': CONSENTED, 'POST /advisor/ask': hung }, '[data-test="question"]');
    await w.get('[data-test="question"]').setValue('q');
    await pressEnterOn(w.get('[data-test="send"]').element);
    await expect.poll(() => w.find('[data-test="stop"]').exists()).toBe(true);
    await expect.poll(focused).toBe('question');
    await pressEnterOn(w.get('[data-test="stop"]').element);
    await expect.poll(() => w.find('[data-test="stopped"]').exists()).toBe(true);
    await expect.poll(focused).toBe('question');
  });
});

describe('the start of a conversation', () => {
  const MIDDLE_THIRD = [HEIGHT / 3, (HEIGHT * 2) / 3] as const;
  const PHONE_TOP_BAR_PX = 75;
  const top = (selector: string) => wrapper!.get(selector).element.getBoundingClientRect().top;

  async function start(width: number, ask: unknown = hung) {
    await page.viewport(width, HEIGHT);
    mockApi({ 'GET /advisor/consent': CONSENTED, 'POST /advisor/ask': ask });
    const { pinia, router } = await setup('/advisor');
    wrapper = mount(AdvisorView, { attachTo: document.body, global: { plugins: [pinia, router] } });
    await expect.poll(() => wrapper!.find('[data-test="question"]').exists()).toBe(true);
    await expect.poll(() => wrapper!.get('.chat').element.getAnimations({ subtree: true }).length).toBe(0);
    return wrapper;
  }

  it.each([768, 1280])('holds the box at the bottom with the examples above it at %i px', async (width) => {
    await start(width);
    expect(top('.entry')).toBeGreaterThan(MIDDLE_THIRD[1]);
    expect(wrapper!.get('.examples').element.getBoundingClientRect().bottom).toBeLessThanOrEqual(top('.composer'));
  });

  it('shows every example above the tab bar on a phone', async () => {
    const TAB_BAR_PX = 98;
    await start(412);
    expect(wrapper!.get('.examples').element.getBoundingClientRect().bottom + PHONE_TOP_BAR_PX).toBeLessThanOrEqual(HEIGHT - TAB_BAR_PX);
  });

  it.each(WIDTHS)('keeps the box where it is on the first question and clears the examples, at %i px', async (width) => {
    const w = await start(width);
    await w.get('[data-test="question"]').setValue('q');
    const before = top('.composer');
    await w.get('form').trigger('submit');
    await expect.poll(() => w.find('[data-test="checking"]').exists()).toBe(true);
    await expect.poll(() => document.querySelectorAll('.examples, .opening').length).toBe(0);
    expect(Math.abs(top('.composer') - before)).toBeLessThanOrEqual(PIXEL_TOLERANCE);
    expect(top('.turn')).toBeLessThan(HEIGHT / 2);
  });

  it('leaves the box where it is when sharing is stopped, when that fails, and when the question is long', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    await page.viewport(1280, HEIGHT);
    let attempt = 0;
    mockApi({ 'GET /advisor/consent': CONSENTED, 'DELETE /advisor/consent': () => (attempt++ ? Response.json(NOT_CONSENTED) : status(500)()) });
    const { pinia, router } = await setup('/advisor');
    wrapper = mount(AdvisorView, { attachTo: document.body, global: { plugins: [pinia, router] } });
    await expect.poll(() => wrapper!.find('.entry').exists()).toBe(true);
    const before = top('.entry');
    await wrapper.get('[data-test="toggle-sharing"]').trigger('click');
    await expect.poll(() => wrapper!.find('[data-test="consent-error"]').exists()).toBe(true);
    expect(top('.entry')).toBe(before);
    await wrapper.get('[data-test="toggle-sharing"]').trigger('click');
    await expect.poll(() => wrapper!.find('[data-test="general-mode"]').exists()).toBe(true);
    expect(top('.entry')).toBe(before);
    const bottom = () => wrapper!.get('.entry').element.getBoundingClientRect().bottom;
    const beforeTyping = bottom();
    await wrapper.get('[data-test="question"]').setValue(LONG_PASTED_WORD);
    expect(bottom()).toBe(beforeTyping);
    vi.restoreAllMocks();
  });

  it('moves nothing on hover', async () => {
    const w = await start(1280);
    const controls = w.findAll('button, a, textarea').map((control) => control.element);
    const boxes = () => controls.map((control) => [(control as HTMLElement).offsetLeft, (control as HTMLElement).offsetTop, (control as HTMLElement).offsetWidth, (control as HTMLElement).offsetHeight]);
    const before = boxes();
    for (const control of controls.filter((element) => !(element as HTMLButtonElement).disabled)) {
      await userEvent.hover(control);
      expect(boxes()).toEqual(before);
    }
  });
});
