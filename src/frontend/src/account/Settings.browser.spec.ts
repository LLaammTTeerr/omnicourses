import { mount } from '@vue/test-utils';
import { expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import App from '../App.vue';
import { NO_GRANTS } from '../admin/testing/fixtures.js';
import '../styles.css';
import { mockApi } from '../testing/fetch.js';
import { setup } from '../testing/signed-in.js';

const PHONE_WIDTH = 360;
const PHONE_HEIGHT = 740;

it('keeps the Settings user ID visible above the phone tabs on forward Tab', async () => {
  await page.viewport(PHONE_WIDTH, PHONE_HEIGHT);
  mockApi({
    'GET /auth/sessions': [],
    'GET /programs': { programs: [] },
    'GET /admin/grants': NO_GRANTS,
    'GET /notifications/unread-count': { unread: 0 },
  });
  const { pinia, router } = await setup('/settings');
  const host = document.createElement('div');
  host.style.paddingTop = `${PHONE_HEIGHT}px`;
  document.body.append(host);
  const w = mount(App, { attachTo: host, global: { plugins: [pinia, router] } });
  try {
    await expect.poll(() => w.find('#user-id').exists()).toBe(true);
    const input = w.get<HTMLInputElement>('#user-id').element;
    const beforeField = w.get<HTMLAnchorElement>('.snav a[href="#data"]').element;
    const tabBar = w.get('.tabbar').element;
    const field = input.getBoundingClientRect();
    const bar = tabBar.getBoundingClientRect();
    beforeField.focus({ preventScroll: true });
    window.scrollBy(0, field.top - bar.top);

    await userEvent.tab();

    expect(document.activeElement).toBe(input);
    expect(input.selectionStart).toBe(0);
    expect(input.selectionEnd).toBe(input.value.length);
    const hit = input.getBoundingClientRect();
    expect(document.elementFromPoint(hit.left + hit.width / 2, hit.top + hit.height / 2)).toBe(input);
  } finally {
    w.unmount();
    host.remove();
  }
});
