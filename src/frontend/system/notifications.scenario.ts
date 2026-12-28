import type { Locator, Page } from '@playwright/test';
import { expect, test } from './fixtures.ts';
import { importTranscript, saveTranscript, signUpAndOnboard } from './journeys.ts';

test.beforeEach(async ({ page }) => {
  await signUpAndOnboard(page);
});

test('a student sees one unread notification after saving a transcript', async ({ page, isMobile }) => {
  await triggerNotification(page);
  await page.goto('/dashboard');
  await expect(oneUnreadEntry(page, isMobile)).toBeVisible();
});

test('a student opens the inbox and reads why they received a notification', async ({ page, isMobile }) => {
  await triggerNotification(page);
  await page.goto('/dashboard');
  await oneUnreadEntry(page, isMobile).click();
  await page.getByRole('link', { name: 'View all notifications' }).click();
  await expect(page.getByRole('heading', { name: 'Your transcript changed' })).toBeVisible();
  await expect(page.getByTestId('notification').getByRole('link', { name: 'Your transcript changed' })).toHaveAttribute('href', '/audit');
});

test('a student marks a notification read and the change persists', async ({ page }) => {
  await triggerNotification(page);
  await page.goto('/notifications');
  await page.getByRole('button', { name: 'Mark as read: Your transcript changed' }).click();
  await expect(page.getByRole('button', { name: 'Mark all as read' })).toBeDisabled();
  await page.reload();
  await expect(page.getByTestId('notification')).toHaveCount(1);
  await expect(page.getByRole('button', { name: /Mark as read:/ })).toHaveCount(0);
});

test('a student without any notifications sees the empty inbox', async ({ page }) => {
  await page.goto('/notifications');
  await expect(page.getByRole('heading', { name: 'No notifications yet' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Mark all as read' })).toHaveCount(0);
});

test('a student follows a transcript notification to the degree audit', async ({ page }) => {
  await triggerNotification(page);
  await page.goto('/notifications');
  await page.getByRole('link', { name: 'Your transcript changed' }).click();
  await expect(page).toHaveURL('/audit');
  await expect(page.getByTestId('unread-badge')).toHaveCount(0);
});

async function triggerNotification(page: Page): Promise<void> {
  await importTranscript(page);
  const openRow = page.getByTestId('edit-0');
  if (await openRow.isVisible()) await openRow.click();
  await page.getByLabel(/^Grade \(out of 10\), row 1/).fill('9.1');
  await saveTranscript(page);
}

function oneUnreadEntry(page: Page, isMobile: boolean): Locator {
  return page.getByRole('button', { name: isMobile ? 'Notifications, 1 unread' : 'Notifications 1 unread', exact: true });
}

test('a student marks every unread notification as read at once', async ({ page }) => {
  await triggerNotification(page);
  await page.goto('/notifications');
  await page.getByRole('button', { name: 'Mark all as read' }).click();
  await expect(page.getByRole('button', { name: /Mark as read:/ })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Mark all as read' })).toBeDisabled();
});

test('a student can reload the inbox after a temporary connection failure', async ({ page }) => {
  await triggerNotification(page);
  await page.route(/\/api\/notifications\?limit=/, (route) => route.abort(), { times: 1 });
  await page.goto('/notifications');
  await expect(page.getByRole('alert')).toContainText('Notifications could not be loaded.');
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByRole('heading', { name: 'Your transcript changed' })).toBeVisible();
});
