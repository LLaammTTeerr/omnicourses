import { mount } from '@vue/test-utils';
import { afterEach, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import { defineComponent, h, ref, withDirectives } from 'vue';
import '../styles.css';
import { vGlide } from './glide.js';

const NAMES = ['Tuần', 'Cả tháng', 'Năm'];
const WIDE = 900;
const NARROW = 300;

afterEach(() => page.viewport(WIDE, WIDE));

function segments() {
  const chosen = ref<number | null>(0);
  const Segments = defineComponent({
    setup: () => () => withDirectives(h('div', { class: 'seg', style: { maxWidth: '100%' } }, NAMES.map((name, i) => h('button', { type: 'button', 'aria-pressed': chosen.value === i }, name))), [[vGlide]]),
  });
  const element = mount(Segments, { attachTo: document.body }).element as HTMLElement;
  return { chosen, element, buttons: [...element.querySelectorAll('button')] };
}

function thumb(element: HTMLElement): number[] {
  const style = getComputedStyle(element);
  return ['--glide-x', '--glide-y', '--glide-w', '--glide-h'].map((name) => Number.parseFloat(style.getPropertyValue(name)));
}
const boxOf = (button: HTMLElement) => [button.offsetLeft, button.offsetTop, button.offsetWidth, button.offsetHeight];

it('starts under the chosen button without moving, then slides to the next one', async () => {
  const { chosen, element, buttons } = segments();
  expect(element.dataset.glide).toBe('still');
  expect(thumb(element)).toEqual(boxOf(buttons[0]!));
  chosen.value = 1;
  await expect.poll(() => thumb(element)).toEqual(boxOf(buttons[1]!));
  expect(element.dataset.glide).toBe('moves');
  expect(getComputedStyle(element, '::before').transitionProperty).toContain('transform');
  expect(getComputedStyle(buttons[1]!).backgroundColor).toBe('rgba(0, 0, 0, 0)');
});

it('stays under the chosen button when the row wraps, and fades out when nothing is chosen', async () => {
  const { chosen, element, buttons } = segments();
  chosen.value = 2;
  await page.viewport(NARROW - 100, WIDE);
  await expect.poll(() => thumb(element)).toEqual(boxOf(buttons[2]!));
  chosen.value = null;
  await expect.poll(() => element.dataset.glide).toBe('gone');
});
