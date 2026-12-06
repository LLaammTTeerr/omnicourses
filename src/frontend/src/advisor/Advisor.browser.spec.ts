import { mount, type VueWrapper } from '@vue/test-utils';
import { createPinia } from 'pinia';
import { afterEach, describe, expect, it } from 'vitest';
import '../styles.css';
import type { Theme } from '../shell/theme.js';
import { textContrast } from '../testing/contrast.js';
import AnswerCard from './AnswerCard.vue';
import { CHECKED_ANSWER } from './testing/fixtures.js';

const THEMES: readonly Theme[] = ['light', 'dark'];
const TEXT_CONTRAST_MIN = 4.5;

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
