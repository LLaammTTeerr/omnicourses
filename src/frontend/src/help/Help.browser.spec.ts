import { mount, type VueWrapper } from '@vue/test-utils';
import { afterEach, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import App from '../App.vue';
import '../fonts.css';
import '../styles.css';
import { mockApi } from '../testing/fetch.js';
import { setup } from '../testing/signed-in.js';

const DESKTOP = [1280, 800] as const;
const PHONE = [360, 740] as const;

let wrapper: VueWrapper | undefined;
afterEach(async () => {
  wrapper?.unmount();
  wrapper = undefined;
  await page.viewport(...DESKTOP);
});

async function open(size: readonly [number, number]): Promise<void> {
  await page.viewport(...size);
  mockApi({ 'GET /guides': { guides: [] }, 'GET /admin/grants': { userId: 'zz', programs: [], permissions: [] }, 'GET /notifications/unread-count': { unread: 0 } });
  const { pinia, router } = await setup('/guides');
  wrapper = mount(App, { global: { plugins: [pinia, router] }, attachTo: document.body });
}
const find = (test: string) => document.querySelector<HTMLElement>(`[data-test="${test}"]`);
const shown = () => expect.poll(() => document.querySelector('dialog[open] #help-title')?.textContent).toBe('Cách dùng: Hướng dẫn');
const gone = () => expect.poll(() => document.querySelector('dialog[open]')).toBeNull();

it('opens from the side menu and with ?, and gives the focus back', async () => {
  await open(DESKTOP);
  const button = find('help-open')!;
  await userEvent.click(button);
  await shown();
  await userEvent.keyboard('{Escape}');
  await gone();
  expect(document.activeElement).toBe(button);
  await userEvent.keyboard('?');
  await shown();
});

it('opens from More on a phone, fits the screen, and gives the focus back to More', async () => {
  await open(PHONE);
  await userEvent.click(find('more')!);
  await expect.poll(() => find('more-help')?.getBoundingClientRect().height ?? 0).toBeGreaterThan(0);
  await userEvent.click(find('more-help')!);
  await shown();
  const dialog = document.querySelector('dialog[open]')!;
  expect(dialog.scrollWidth).toBeLessThanOrEqual(dialog.clientWidth);
  await userEvent.keyboard('{Escape}');
  await gone();
  expect(document.activeElement).toBe(find('more'));
});
