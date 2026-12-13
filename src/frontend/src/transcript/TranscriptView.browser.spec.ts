import { mount, type VueWrapper } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { RouterView } from 'vue-router';
import { CURRICULUM } from '../plans/testing/fixtures.js';
import '../styles.css';
import { mockApi } from '../testing/fetch.js';
import { focused, pressEnterOn } from '../testing/focus.js';
import { setup } from '../testing/signed-in.js';

describe('TranscriptView in a real browser: where focus goes when the pressed control goes away (APG dialog pattern, note 2)', () => {
  let wrapper: VueWrapper | undefined;

  afterEach(() => {
    wrapper?.unmount();
    wrapper = undefined;
    vi.restoreAllMocks();
  });

  it('moves focus from "Cancel changes" to "Add row"', async () => {
    mockApi({ 'GET /users/me/transcript': { rows: [] }, 'GET /programs/APCS/curricula/2024': CURRICULUM });
    const app = await setup('/transcript');
    wrapper = mount(RouterView, { attachTo: document.body, global: { plugins: [app.pinia, app.router] } });
    await expect.poll(() => wrapper!.find('#add-row').exists()).toBe(true);
    await pressEnterOn(wrapper.get('#add-row').element);
    await expect.poll(() => wrapper!.find('[data-test="cancel-edits"]').exists()).toBe(true);
    await pressEnterOn(wrapper.get('[data-test="cancel-edits"]').element);
    await expect.poll(() => wrapper!.find('[data-test="cancel-edits"]').exists()).toBe(false);
    await expect.poll(focused).toBe('add-row');
  });
});
