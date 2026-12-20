import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils';
import { afterEach, expect, it } from 'vitest';
import { useLocale } from '../locale.js';
import { mockApi, restoreMocksAfterCheckingCalls } from '../testing/fetch.js';
import { setup } from '../testing/signed-in.js';
import NotificationPreview from './NotificationPreview.vue';
import { list } from './testing/fixtures.js';

enableAutoUnmount(afterEach);
afterEach(() => {
  localStorage.clear();
  restoreMocksAfterCheckingCalls();
});

it('announces loading through a live region mounted outside the closed bell preview', async () => {
  let answer: (response: Response) => void = () => {};
  const pending = new Promise<Response>((resolve) => { answer = resolve; });
  mockApi({ 'GET /notifications': () => pending });
  const { pinia, router } = await setup('/notifications');
  useLocale().set('en');
  const w = mount(NotificationPreview, { global: { plugins: [pinia, router] } });
  const panel = w.get('[popover]').element;
  const existing = w.get('[role="status"]').element;
  expect(existing.textContent).toBe('');
  expect(panel.contains(existing)).toBe(false);
  panel.dispatchEvent(Object.assign(new Event('beforetoggle'), { newState: 'open' }));
  await flushPromises();
  expect(w.get('[role="status"]').element).toBe(existing);
  expect(existing.textContent).toBe('Loading notifications…');
  answer(Response.json(list()));
  await flushPromises();
  expect(existing.textContent).toBe('');
});
