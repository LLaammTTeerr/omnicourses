import { mount, type VueWrapper } from '@vue/test-utils';
import { afterEach, describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import AuthFrame from './auth/AuthFrame.vue';
import { groupClass, GROUP_IDS } from './groups.js';
import './styles.css';
import { borderContrast, textContrast } from './testing/contrast.js';
import { setup } from './testing/signed-in.js';
import type { Theme } from './shell/theme.js';

const THEMES: readonly Theme[] = ['light', 'dark'];
const TEXT_CONTRAST_MIN = 4.5;
const NON_TEXT_CONTRAST_MIN = 3;
const DESKTOP = 1280;
const HEIGHT = 800;

let host: HTMLDivElement | undefined;
let wrapper: VueWrapper | undefined;

function draw(html: string): HTMLDivElement {
  host = document.createElement('div');
  host.innerHTML = html;
  document.body.append(host);
  return host;
}

function inTheme(theme: Theme): void {
  document.documentElement.dataset.theme = theme;
}

afterEach(() => {
  host?.remove();
  host = undefined;
  delete document.documentElement.dataset.theme;
});

describe('colour pairs of #119 (A11Y-01e, f)', () => {
  it.each(THEMES)('keeps white text on a hovered primary button at 4.5:1 (%s)', async (theme) => {
    inTheme(theme);
    const button = draw('<button class="btn primary" type="button">Lưu</button>').querySelector('button')!;
    await userEvent.hover(button);
    await expect.poll(() => button.matches(':hover')).toBe(true);
    await Promise.all(button.getAnimations().map((a) => a.finished));
    expect(textContrast(button)).toBeGreaterThanOrEqual(TEXT_CONTRAST_MIN);
  });

  it.each(THEMES)('keeps a text field’s border at 3:1 on every group tint (%s)', (theme) => {
    inTheme(theme);
    for (const group of GROUP_IDS) {
      const field = draw(`<div class="${groupClass(group)}" style="background: var(--c-soft); padding: 8px"><input class="input"></div>`).querySelector('input')!;
      expect(borderContrast(field), group).toBeGreaterThanOrEqual(NON_TEXT_CONTRAST_MIN);
      host!.remove();
    }
  });

  it.each(THEMES)('keeps the text of the sign-in and sign-up frame at 4.5:1 (%s)', async (theme) => {
    inTheme(theme);
    await page.viewport(DESKTOP, HEIGHT);
    const { pinia, router } = await setup('/sign-up', { signedIn: false });
    wrapper = mount(AuthFrame, {
      props: { title: 'Một tiêu đề thử' },
      slots: { default: '<label class="label">Một nhãn thử</label><p class="hint">Một gợi ý thử.</p>', other: 'Một câu thử. <a class="link" href="#">Một liên kết thử</a>' },
      global: { plugins: [pinia, router] },
      attachTo: document.body,
    });
    for (const selector of ['h1', '.label', '.hint', '.auth-other', '.auth-other a']) expect(textContrast(wrapper.element.querySelector(selector)!), selector).toBeGreaterThanOrEqual(TEXT_CONTRAST_MIN);
    wrapper.unmount();
    wrapper = undefined;
  });
});
