import { mount } from '@vue/test-utils';
import { expect, it } from 'vitest';
import { nextTick } from 'vue';
import { signedInPinia } from '../testing/signed-in.js';
import OfflineNotice from './OfflineNotice.vue';

it('says when the network is gone and leaves when it is back', async () => {
  const w = mount(OfflineNotice, { global: { plugins: [signedInPinia()] } });
  const notice = () => w.find('[data-test="offline"]');
  expect(notice().exists()).toBe(false);
  window.dispatchEvent(new Event('offline'));
  await nextTick();
  expect(notice().text()).toContain('Mất kết nối mạng');
  window.dispatchEvent(new Event('online'));
  await nextTick();
  expect(notice().exists()).toBe(false);
});
