import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { page } from 'vitest/browser';
import { RouterView } from 'vue-router';
import '../styles.css';
import { mockApi } from '../testing/fetch.js';
import { setup } from '../testing/signed-in.js';
import { NOT_STARTED } from './api.js';

const PHONE_WIDTH = 360;
const DESKTOP_WIDTH = 1280;
const HEIGHT = 740;
const VISUALLY_HIDDEN_WIDTH = 1;

describe('OnboardingView in a real browser: the brand in the top bar', () => {
  let wrapper: VueWrapper | undefined;

  afterEach(async () => {
    await page.viewport(DESKTOP_WIDTH, HEIGHT);
    wrapper?.unmount();
    wrapper = undefined;
    vi.restoreAllMocks();
  });

  async function brandNameAt(width: number): Promise<HTMLElement> {
    await page.viewport(width, HEIGHT);
    mockApi({ 'GET /programs': { programs: [] } });
    const app = await setup('/onboarding', { onboarded: NOT_STARTED });
    wrapper = mount(RouterView, { attachTo: document.body, global: { plugins: [app.pinia, app.router] } });
    await flushPromises();
    const home = page.getByRole('link', { name: 'OmniCourse' });
    await expect.element(home).toBeVisible();
    return home.element().querySelector<HTMLElement>('.name')!;
  }

  it('shows only the logo on a phone, and keeps the name for screen readers', async () => {
    const name = await brandNameAt(PHONE_WIDTH);
    expect(name.getBoundingClientRect().width).toBeLessThanOrEqual(VISUALLY_HIDDEN_WIDTH);
  });

  it('shows the name beside the logo on a wide screen', async () => {
    const name = await brandNameAt(DESKTOP_WIDTH);
    expect(name.getBoundingClientRect().width).toBeGreaterThan(VISUALLY_HIDDEN_WIDTH);
  });
});
