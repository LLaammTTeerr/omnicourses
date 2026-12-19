import { mount } from '@vue/test-utils';
import { expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import '../styles.css';
import { mockApi, status } from '../testing/fetch.js';
import { setup } from '../testing/signed-in.js';
import AdvisorView from './AdvisorView.vue';
import { CONSENTED } from './testing/fixtures.js';

const PHONE_WIDTH = 360;
const PHONE_HEIGHT = 740;
const ABOVE_TAB_BAR = 115;

it('keeps an example visible when keyboard focus moves above the composer after a failed ask', async () => {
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
    const [previous, target] = w.findAll<HTMLButtonElement>('[data-test="example"]');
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
