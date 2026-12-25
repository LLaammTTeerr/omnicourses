import { mount, type VueWrapper } from '@vue/test-utils';
import { afterEach, describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import '../styles.css';
import App from '../App.vue';
import { mockApi } from '../testing/fetch.js';
import { setup } from '../testing/signed-in.js';
import { calendar, REGISTRATION } from './testing/fixtures.js';

const LAPTOP = { width: 1280, height: 720 };
const WIDEST_CLASSIC_SCROLLBAR = 17;

describe('the week grid in the app at laptop width', () => {
  let wrapper: VueWrapper | undefined;

  afterEach(() => {
    wrapper?.unmount();
  });

  it('shows all seven days without scrolling sideways, even beside a scrollbar', async () => {
    await page.viewport(LAPTOP.width - WIDEST_CLASSIC_SCROLLBAR, LAPTOP.height);
    mockApi({ 'GET /academic-calendar': calendar([REGISTRATION]) });
    const app = await setup('/calendar');
    wrapper = mount(App, { attachTo: document.body, global: { plugins: [app.pinia, app.router] } });
    await expect.poll(() => wrapper!.find('[data-test="week"]').exists()).toBe(true);
    const grid = wrapper.get('.cal-scroll').element;
    expect(grid.scrollWidth).toBeLessThanOrEqual(grid.clientWidth);
  });
});
