import { mount } from '@vue/test-utils';
import { createPinia } from 'pinia';
import { expect, it, vi } from 'vitest';
import { createRouter, createWebHistory } from 'vue-router';
import HistoryButtons from './HistoryButtons.vue';
import { SHELL_MESSAGES } from './messages.js';

const page = { render: () => null };

it('goes back and forward through the pages opened in the app, and offers neither where there is none', async () => {
  const router = createRouter({ history: createWebHistory(), routes: [{ path: '/zz-first', component: page }, { path: '/zz-second', component: page }] });
  await router.push('/zz-first');
  const w = mount(HistoryButtons, { global: { plugins: [createPinia(), router] }, attachTo: document.body });
  const back = w.get<HTMLButtonElement>('[data-test="history-back"]');
  const forward = w.get<HTMLButtonElement>('[data-test="history-forward"]');
  const offered = () => [back.element.disabled, forward.element.disabled].map((disabled) => !disabled);
  expect(back.attributes('aria-label')).toBe(SHELL_MESSAGES.vi.back);
  expect(forward.attributes('aria-label')).toBe(SHELL_MESSAGES.vi.forward);
  expect(offered()).toEqual([false, false]);

  await router.push('/zz-second');
  await vi.waitFor(() => expect(offered()).toEqual([true, false]));

  await back.trigger('click');
  await vi.waitFor(() => expect(router.currentRoute.value.path).toBe('/zz-first'));
  await vi.waitFor(() => expect(offered()).toEqual([false, true]));

  await forward.trigger('click');
  await vi.waitFor(() => expect(router.currentRoute.value.path).toBe('/zz-second'));
  await vi.waitFor(() => expect(offered()).toEqual([true, false]));
  w.unmount();
});
