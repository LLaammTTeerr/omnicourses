import { mount } from '@vue/test-utils';
import { expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import '../styles.css';
import { mockApi, hung, status } from '../testing/fetch.js';
import { setup } from '../testing/signed-in.js';
import AdvisorView from './AdvisorView.vue';
import { CONSENTED, NOT_CONSENTED } from './testing/fixtures.js';

const PHONE_WIDTH = 360;
const PHONE_HEIGHT = 740;
const ABOVE_TAB_BAR = 115;
const LOCKED_OPACITY = '0.5';
const PHONES_ON_THEIR_SIDE = [
  [568, 320],
  [667, 375],
  [915, 412],
] as const;

it('keeps the manual path visible when keyboard focus moves above the composer after a failed ask', async () => {
  await page.viewport(PHONE_WIDTH, PHONE_HEIGHT);
  mockApi({ 'GET /advisor/consent': CONSENTED, 'POST /advisor/ask': status(503, { code: 'ai_unavailable' }) });
  const { pinia, router } = await setup('/advisor');
  const host = document.createElement('div');
  host.style.paddingTop = `${PHONE_HEIGHT}px`;
  document.body.append(host);
  const w = mount(AdvisorView, { attachTo: host, global: { plugins: [pinia, router] } });
  try {
    await expect.poll(() => w.find('[data-test="send"]').exists()).toBe(true);
    await w.get('[data-test="question"]').setValue('What is the minimum course load?');
    await w.get('form').trigger('submit');
    await expect.poll(() => w.find('[data-test="failure"]').exists()).toBe(true);
    const previous = w.find<HTMLElement>('[data-test="ask-again"]');
    const target = w.find<HTMLElement>('[data-test="manual-guides"]');
    previous!.element.focus({ preventScroll: true });
    window.scrollBy(0, target!.element.getBoundingClientRect().bottom - PHONE_HEIGHT + ABOVE_TAB_BAR);

    await userEvent.tab();

    expect(document.activeElement).toBe(target!.element);
    const hit = target!.element.getBoundingClientRect();
    expect(target!.element.contains(document.elementFromPoint(hit.left + hit.width / 2, hit.top + hit.height / 2))).toBe(true);
    w.get<HTMLTextAreaElement>('[data-test="question"]').element.focus();
    expect(getComputedStyle(w.get('.composer').element).position).toBe('sticky');
  } finally {
    w.unmount();
    host.remove();
  }
});

it.each(PHONES_ON_THEIR_SIDE)('keeps the question box off the conversation on a phone held sideways (%i x %i)', async (width, height) => {
  await page.viewport(width, height);
  mockApi({ 'GET /advisor/consent': CONSENTED });
  const { pinia, router } = await setup('/advisor');
  const w = mount(AdvisorView, { attachTo: document.body, global: { plugins: [pinia, router] } });
  try {
    await expect.poll(() => w.find('[data-test="send"]').exists()).toBe(true);
    window.scrollTo(0, 0);
    expect(getComputedStyle(w.get('.composer').element).position).toBe('static');
    const box = (selector: string) => w.get(selector).element.getBoundingClientRect();
    expect(box('.composer').top).toBeGreaterThanOrEqual(box('.opening').bottom);
    expect(box('.composer').top).toBeGreaterThanOrEqual(box('.examples').bottom);
  } finally {
    w.unmount();
  }
});

it('dims a control that is locked while an answer is on its way', async () => {
  await page.viewport(PHONE_WIDTH, PHONE_HEIGHT);
  mockApi({ 'GET /advisor/consent': NOT_CONSENTED, 'PUT /advisor/consent': NOT_CONSENTED, 'POST /advisor/ask': hung });
  const { pinia, router } = await setup('/advisor');
  const w = mount(AdvisorView, { attachTo: document.body, global: { plugins: [pinia, router] } });
  try {
    await expect.poll(() => w.find('[data-test="not-now"]').exists()).toBe(true);
    await w.get('[data-test="not-now"]').trigger('click');
    await expect.poll(() => w.find('[data-test="send"]').exists()).toBe(true);
    await w.get('[data-test="question"]').setValue('What is the minimum course load?');
    await w.get('form').trigger('submit');
    const locked = w.get('[data-test="toggle-sharing"]');
    await expect.poll(() => locked.attributes('aria-disabled')).toBe('true');
    await expect.poll(() => getComputedStyle(locked.element).opacity).toBe(LOCKED_OPACITY);
    expect(getComputedStyle(locked.element).cursor).toBe('not-allowed');
  } finally {
    w.unmount();
  }
});
