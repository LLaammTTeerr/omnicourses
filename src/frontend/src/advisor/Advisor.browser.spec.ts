import { mount, type VueWrapper } from '@vue/test-utils';
import { createPinia } from 'pinia';
import { afterEach, describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import '../styles.css';
import type { Theme } from '../shell/theme.js';
import { textContrast } from '../testing/contrast.js';
import { mockApi } from '../testing/fetch.js';
import { setup } from '../testing/signed-in.js';
import AdvisorView from './AdvisorView.vue';
import AnswerCard from './AnswerCard.vue';
import { CHECKED_ANSWER, CONSENTED } from './testing/fixtures.js';

const THEMES: readonly Theme[] = ['light', 'dark'];
const TEXT_CONTRAST_MIN = 4.5;
const WIDTHS = [360, 768, 1280];
const HEIGHT = 800;

let wrapper: VueWrapper | undefined;

afterEach(() => {
  wrapper?.unmount();
  wrapper = undefined;
  delete document.documentElement.dataset.theme;
  document.body.style.background = '';
});

describe('the advisor answer (UC-08 usability)', () => {
  it.each(THEMES)('keeps every source label, quote, citation, explanation and the badge at 4.5:1 (%s)', (theme) => {
    document.documentElement.dataset.theme = theme;
    document.body.style.background = 'var(--bg)';
    wrapper = mount(AnswerCard, { props: { answer: CHECKED_ANSWER, sharing: false }, attachTo: document.body, global: { plugins: [createPinia()] } });
    for (const selector of ['.source', '.facts li', 'blockquote', 'figcaption', '.explanation p', '.badge']) {
      for (const el of wrapper.findAll(selector)) expect(textContrast(el.element), `${selector} in ${theme}`).toBeGreaterThanOrEqual(TEXT_CONTRAST_MIN);
    }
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
});
