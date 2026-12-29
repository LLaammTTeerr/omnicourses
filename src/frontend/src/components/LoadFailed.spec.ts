import { mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { expect, it } from 'vitest';
import { SHELL_MESSAGES } from '../shell/messages.js';
import LoadFailed from './LoadFailed.vue';

it('says what failed in an alert and asks for a retry', async () => {
  const pinia = createPinia();
  setActivePinia(pinia);
  const w = mount(LoadFailed, { props: { text: 'zz-failed' }, global: { plugins: [pinia] } });
  expect(w.get('[role="alert"]').text()).toBe(`zz-failed${SHELL_MESSAGES.vi.retry}`);
  await w.get('button').trigger('click');
  expect(w.emitted('retry')).toHaveLength(1);
});
