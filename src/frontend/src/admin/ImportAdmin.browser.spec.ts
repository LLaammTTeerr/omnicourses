import { mount, type VueWrapper } from '@vue/test-utils';
import { expect, it } from 'vitest';
import { page } from 'vitest/browser';
import App from '../App.vue';
import '../styles.css';
import { mockApi } from '../testing/fetch.js';
import { setup } from '../testing/signed-in.js';
import { CATALOG_MAINTAINER } from './testing/fixtures.js';

const VIEWPORT_HEIGHT = 800;
const VIEWPORT_WIDTHS = [400, 1280];

let wrapper: VueWrapper | undefined;

it.each(VIEWPORT_WIDTHS)('shows the CSV template above the file box without sideways scrolling at %i px', async (width) => {
  await page.viewport(width, VIEWPORT_HEIGHT);
  mockApi({
    'GET /admin/grants': CATALOG_MAINTAINER,
    'GET /notifications/unread-count': { unread: 0 },
  });
  const { pinia, router } = await setup('/admin/import');
  wrapper = mount(App, { attachTo: document.body, global: { plugins: [pinia, router] } });

  const bounds = (test: string) => wrapper!.get(`[data-test="${test}"]`).element.getBoundingClientRect();
  await expect.poll(() => wrapper!.find('[data-test=import-template]').exists()).toBe(true);
  const sampleBounds = bounds('import-template');
  const fileBounds = wrapper.get('.import-file').element.getBoundingClientRect();

  expect.soft(sampleBounds.bottom).toBeLessThanOrEqual(fileBounds.top);
  expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(window.innerWidth);
});
