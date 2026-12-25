import { mount } from '@vue/test-utils';
import { describe, expect, it, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import '../styles.css';
import { useAuth } from '../auth/store.js';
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

const ESCAPES = 3;
const PHONE_WIDTH = 375;
const PHONE_HEIGHT = 800;

describe('SharePlanDialog in a real browser: where focus goes when the pressed button goes away (APG dialog pattern)', () => {
  function openWith(share: PlanShare | null, displayName?: string) {
    const pinia = signedInPinia();
    if (displayName) useAuth().user!.displayName = displayName;
    mockApi({
      [`GET /plans/${PLAN_ID}/share`]: { share },
      [`PUT /plans/${PLAN_ID}/share`]: SHARE,
      [`DELETE /plans/${PLAN_ID}/share`]: status(204),
    });
    mount(SharePlanDialog, {
      props: { open: true, planId: PLAN_ID, planName: 'Kế hoạch chính' },
      global: { plugins: [pinia] },
      attachTo: document.body,
    });
  }

  async function pressWithKeyboard(name: string) {
    const button = page.getByRole('button', { name });
    await expect.element(button).toBeEnabled();
    (button.element() as HTMLButtonElement).focus();
    await userEvent.keyboard('{Enter}');
  }

  it('stays open, however often Escape is pressed, while unsaved choices are not discarded', async () => {
    openWith(SHARE);
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    await page.getByRole('checkbox', { name: /Hiện tên hiển thị/ }).click();

    for (let asked = 1; asked <= ESCAPES; asked++) {
      await userEvent.keyboard('{Escape}');
      await expect.poll(() => confirm.mock.calls.length).toBe(asked);
    }

    await expect.element(page.getByRole('dialog')).toBeVisible();
    expect(document.querySelector('dialog')!.matches(':modal')).toBe(true);
  });

  it('keeps a long name without spaces inside a phone-wide dialog', async () => {
    await page.viewport(PHONE_WIDTH, PHONE_HEIGHT);
    openWith(SHARE, 'synthetic.student.with.a.very.long.address@students.example.com');
    const dialog = () => document.querySelector('dialog')!;

    await expect.element(page.getByRole('checkbox', { name: /Hiện tên hiển thị/ })).toBeVisible();

    const label = dialog().querySelector('label.check span')!;
    expect(label.getBoundingClientRect().right).toBeLessThanOrEqual(dialog().getBoundingClientRect().right);
  });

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
