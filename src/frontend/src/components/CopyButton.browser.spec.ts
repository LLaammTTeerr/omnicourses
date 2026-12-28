import { mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { page } from 'vitest/browser';
import '../fonts.css';
import '../styles.css';
import { capitalsCentre, centre, loadLabelFont } from '../testing/alignment.js';
import CopyButton from './CopyButton.vue';

const HALF_A_PIXEL = 0.5;

let host: HTMLDivElement;
beforeEach(async () => {
  setActivePinia(createPinia());
  host = document.createElement('div');
  host.style.display = 'flex';
  document.body.append(host);
  vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue();
  await loadLabelFont();
});
afterEach(() => {
  host.remove();
  vi.restoreAllMocks();
});

it.each(['Chép', 'Chép mã người dùng'])('keeps the size of "%s" while the two labels cross in a blur', async (label) => {
  const w = mount(CopyButton, { attachTo: host, props: { text: 'zz', label }, global: { stubs: { transition: false } } });
  const button = w.get('button').element;
  const size = () => [getComputedStyle(button).width, getComputedStyle(button).height].map(parseFloat);
  await document.fonts.ready;
  const atRest = size();
  expect(atRest[1]).toBe(40);
  await page.getByRole('button', { name: label }).click();
  await expect.poll(() => w.findAll('.copy-face').length).toBe(2);
  expect(getComputedStyle(w.get('.swap-blur-leave-active').element).transitionProperty).toContain('filter');
  expect(w.get('.copy-faces').element.scrollWidth).toBeLessThanOrEqual(w.get('.copy-faces').element.clientWidth);
  await expect.poll(() => w.findAll('.copy-face').map((face) => face.text())).toEqual(['Đã chép']);
  expect(size()[1]).toBe(atRest[1]);
  expect(Math.abs(size()[0]! - atRest[0]!)).toBeLessThan(HALF_A_PIXEL);
});

it('puts its label on the same line as the label of a button beside it', () => {
  host.innerHTML = '<button class="btn">Chép</button><div style="display: flex"></div>';
  const beside = host.querySelector('button')!;
  const w = mount(CopyButton, { attachTo: host.querySelector('div')!, props: { text: 'zz', label: 'Chép' }, global: { stubs: { transition: false } } });
  const icon = w.get('.copy-face .icon').element;
  expect(centre(icon)).toBe(centre(beside));
  expect(Math.abs(capitalsCentre(w.get<HTMLElement>('.copy-face').element) - capitalsCentre(beside))).toBeLessThan(HALF_A_PIXEL);
});
