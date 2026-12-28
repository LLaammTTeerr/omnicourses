import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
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
const SMALL_PHONE_HEIGHT = 667;
const BORDER_WIDTH = 1;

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
    await page.getByRole('checkbox', { name: /Hiện tên của tôi/ }).click();

    const footer = () => document.querySelector('.share-acts')!.getBoundingClientRect().height;
    const height = footer();
    const keep = page.getByRole('button', { name: 'Sửa tiếp' });

    for (let asked = 1; asked <= ESCAPES; asked++) {
      await userEvent.keyboard('{Escape}');
      await expect.element(keep).toHaveFocus();
      expect(footer()).toBe(height);
    }
    await userEvent.keyboard('{Enter}');
    await expect.element(page.getByRole('checkbox', { name: /Hiện tên của tôi/ })).toHaveFocus();
    await expect.element(page.getByRole('checkbox', { name: /Hiện tên của tôi/ })).toBeChecked();

    await expect.element(page.getByRole('dialog')).toBeVisible();
    expect(document.querySelector('dialog')!.matches(':modal')).toBe(true);
  });

  it('keeps a long name without spaces inside a phone-wide dialog', async () => {
    await page.viewport(PHONE_WIDTH, PHONE_HEIGHT);
    openWith(SHARE, 'synthetic.student.with.a.very.long.address@students.example.com');
    const dialog = () => document.querySelector('dialog')!;

    await expect.element(page.getByRole('checkbox', { name: /Hiện tên của tôi/ })).toBeVisible();

    const label = dialog().querySelector('label.check span')!;
    expect(label.getBoundingClientRect().right).toBeLessThanOrEqual(dialog().getBoundingClientRect().right);
  });

  it('moves focus to "Copy link" once a link is created', async () => {
    openWith(null);
    await pressWithKeyboard('Tạo liên kết');
    await expect.element(page.getByRole('button', { name: 'Sao chép liên kết' })).toHaveFocus();
  });

  it('moves focus to "Copy link" once the choices are saved, because "Save" is off again', async () => {
    openWith(SHARE);
    await page.getByRole('checkbox', { name: /Hiện tên của tôi/ }).click();
    await pressWithKeyboard('Lưu thay đổi');
    await expect.element(page.getByRole('button', { name: 'Sao chép liên kết' })).toHaveFocus();
  });

  it('keeps "Save" in view on a small phone while the choices above it are ticked', async () => {
    await page.viewport(PHONE_WIDTH, SMALL_PHONE_HEIGHT);
    openWith(SHARE);
    const save = page.getByRole('button', { name: 'Lưu thay đổi' });
    await page.getByRole('checkbox', { name: /Hiện tên của tôi/ }).click();
    await expect.element(save).toBeEnabled();
    const dialog = document.querySelector('dialog')!;
    for (const scrollTop of [0, dialog.scrollHeight]) {
      dialog.scrollTop = scrollTop;
      const { bottom } = dialog.querySelector('.share-acts')!.getBoundingClientRect();
      expect(dialog.getBoundingClientRect().bottom - bottom).toBeCloseTo(BORDER_WIDTH, 0);
      expect(save.element().getBoundingClientRect().bottom).toBeLessThan(bottom);
    }
  });

  it.each([
    [320, 568],
    [PHONE_WIDTH, SMALL_PHONE_HEIGHT],
  ])('shows the whole privacy warning above "Save" once its choice is ticked on a %i x %i phone (ADR 0010)', async (width, height) => {
    await page.viewport(width, height);
    openWith(SHARE);
    const choice = page.getByRole('checkbox', { name: /Hiện lỗi môn tiên quyết/ });
    await choice.click();
    const dialog = document.querySelector('dialog')!;
    const warning = () => dialog.querySelector('[data-test="transcript-checks-warning"]')!.getBoundingClientRect();
    await expect.poll(() => warning().bottom).toBeLessThanOrEqual(dialog.querySelector('.share-acts')!.getBoundingClientRect().top);
    expect(choice.element().getBoundingClientRect().top).toBeGreaterThanOrEqual(dialog.getBoundingClientRect().top);
  });

  it('moves focus to the footer\'s "Cancel", where "Stop sharing" was, once sharing stops', async () => {
    openWith(SHARE);
    await pressWithKeyboard('Ngừng chia sẻ');
    await expect.element(page.getByRole('button', { name: 'Hủy' })).toHaveFocus();
  });
});
