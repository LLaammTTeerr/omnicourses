import { mount, type VueWrapper } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import '../styles.css';
import { PLAN_ID } from '../plans/testing/fixtures.js';
import { mockApi, status } from '../testing/fetch.js';
import { signedInPinia } from '../testing/signed-in.js';
import type { PlanShare } from './api.js';
import SharePlanDialog from './SharePlanDialog.vue';

const SHARE: PlanShare = {
  token: 'q3T0c6mJm0mB1bqT8mWl2k0E1e8b6Zb1K3w1r5yX9aA',
  showName: false,
  showTranscriptChecks: false,
  createdAt: '2026-11-25T10:30:00.000Z',
};

describe('SharePlanDialog in a real browser: where focus goes when the pressed button goes away (APG dialog pattern)', () => {
  let wrapper: VueWrapper | undefined;

  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  afterEach(() => {
    wrapper?.unmount();
    wrapper = undefined;
    vi.restoreAllMocks();
  });

  function openWith(share: PlanShare | null) {
    mockApi({
      [`GET /plans/${PLAN_ID}/share`]: { share },
      [`PUT /plans/${PLAN_ID}/share`]: SHARE,
      [`DELETE /plans/${PLAN_ID}/share`]: status(204),
    });
    wrapper = mount(SharePlanDialog, {
      props: { open: true, planId: PLAN_ID, planName: 'Kế hoạch chính' },
      global: { plugins: [signedInPinia()] },
      attachTo: document.body,
    });
  }

  async function pressWithKeyboard(name: string) {
    const button = page.getByRole('button', { name });
    await expect.element(button).toBeEnabled();
    (button.element() as HTMLButtonElement).focus();
    await userEvent.keyboard('{Enter}');
  }

  it('moves focus to "Copy link" once a link is created', async () => {
    openWith(null);
    await pressWithKeyboard('Tạo liên kết chia sẻ');
    await expect.element(page.getByRole('button', { name: 'Sao chép liên kết' })).toHaveFocus();
  });

  it('moves focus to the footer\'s "Close", where "Stop sharing" was, once sharing stops', async () => {
    openWith(SHARE);
    await pressWithKeyboard('Ngừng chia sẻ');
    await expect.element(page.getByRole('button', { name: 'Đóng' }).last()).toHaveFocus();
  });
});
