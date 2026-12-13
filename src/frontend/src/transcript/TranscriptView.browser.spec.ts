import { mount, type VueWrapper } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { userEvent } from 'vitest/browser';
import { RouterView } from 'vue-router';
import { CURRICULUM } from '../plans/testing/fixtures.js';
import '../styles.css';
import { mockApi } from '../testing/fetch.js';
import { focused, pressEnterOn } from '../testing/focus.js';
import { setup } from '../testing/signed-in.js';
import type { TranscriptRow } from './api.js';
import { MAX_ROWS } from './rows.js';

const savedRow = (i: number): TranscriptRow => ({
  courseCode: `ZZ${i}`,
  courseName: `Môn thử ${i + 1}`,
  credits: 3,
  result: 'pass',
  grade: null,
  term: { year: 2024, number: 1 },
});
const FULL_TRANSCRIPT = Array.from({ length: MAX_ROWS }, (_unused, i) => savedRow(i));
const FULL_TRANSCRIPT_RENDER_MS = 10_000;
const rendered = { timeout: FULL_TRANSCRIPT_RENDER_MS };

describe('TranscriptView in a real browser: where focus goes when the pressed control goes away (APG dialog pattern, note 2)', () => {
  let wrapper: VueWrapper | undefined;

  afterEach(() => {
    wrapper?.unmount();
    wrapper = undefined;
    vi.restoreAllMocks();
  });

  async function render(rows: TranscriptRow[]): Promise<VueWrapper> {
    mockApi({ 'GET /users/me/transcript': { rows }, 'GET /programs/APCS/curricula/2024': CURRICULUM });
    const app = await setup('/transcript');
    wrapper = mount(RouterView, { attachTo: document.body, global: { plugins: [app.pinia, app.router] } });
    await expect.poll(() => wrapper!.find('#add-row').exists(), rendered).toBe(true);
    return wrapper;
  }

  async function cancelChanges(w: VueWrapper): Promise<void> {
    await expect.poll(() => w.find('[data-test="cancel-edits"]').exists(), rendered).toBe(true);
    await pressEnterOn(w.get('[data-test="cancel-edits"]').element);
    await expect.poll(() => w.find('[data-test="cancel-edits"]').exists(), rendered).toBe(false);
  }

  it('moves focus from "Cancel changes" to "Add row"', async () => {
    const w = await render([]);
    await pressEnterOn(w.get('#add-row').element);
    await cancelChanges(w);
    await expect.poll(focused).toBe('add-row');
  });

  it('moves focus from "Cancel changes" to the review heading when the restored transcript is full and "Add row" is off', async () => {
    const w = await render(FULL_TRANSCRIPT);
    await userEvent.fill(w.get('[data-test="row-0"] .code-input').element, 'ZZ999');
    await cancelChanges(w);
    expect(w.get('#add-row').attributes('disabled')).toBeDefined();
    await expect.poll(focused, rendered).toBe('review-title');
  });
});
