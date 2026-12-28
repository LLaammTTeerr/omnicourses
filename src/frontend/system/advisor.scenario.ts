import type { Page } from '@playwright/test';
import { expect, test } from './fixtures.ts';
import { importTranscript, openPlan, signUpAndOnboard } from './journeys.ts';

async function openAdvisor(page: Page) {
  await signUpAndOnboard(page);
  await page.goto('/advisor');
}

async function askInGeneralMode(page: Page, question: string) {
  await openAdvisor(page);
  await page.getByTestId('not-now').click();
  await page.getByTestId('question').fill(question);
  await page.getByTestId('send').click();
}

test('a student can grant record sharing and finds it still enabled after reopening the advisor', async ({ page }) => {
  await openAdvisor(page);
  await page.getByTestId('agree').click();
  await expect(page.getByTestId('mode')).toContainText('Using your record, without your name');
  await page.reload();
  await expect(page.getByTestId('mode')).toContainText('Using your record, without your name');
});

test('a student can withdraw record sharing and the advisor asks again after reopening', async ({ page }) => {
  await openAdvisor(page);
  await page.getByTestId('agree').click();
  await page.getByRole('button', { name: 'Stop sharing my record' }).click();
  await expect(page.getByTestId('general-mode')).toBeVisible();
  await page.reload();
  await expect(page.getByTestId('consent')).toBeVisible();
});

test('the advisor declines an unrelated question without an AI provider', async ({ page }) => {
  await askInGeneralMode(page, 'What is the weather tomorrow in Ho Chi Minh City?');
  await expect(page.getByTestId('answer')).toHaveAttribute('data-outcome', 'off_topic');
});

test('the advisor asks for consent before checking the student’s GPA', async ({ page }) => {
  await askInGeneralMode(page, 'What is my GPA right now?');
  const answer = page.getByTestId('answer');
  await expect(answer).toHaveAttribute('data-outcome', 'needs_consent');
  await expect(answer.getByTestId('share-from-answer')).toBeVisible();
});

test('an unavailable advisor keeps the question and offers the manual guides', async ({ page }) => {
  const question = 'How many credits can I register for next term?';
  await askInGeneralMode(page, question);
  await expect(page.getByTestId('failure')).toHaveAttribute('data-failure', 'unavailable');
  await expect(page.getByTestId('turn')).toContainText(question);
  await expect(page.getByTestId('ask-again')).toBeEnabled();
  await page.getByTestId('manual-guides').click();
  await expect(page).toHaveURL('/guides');
});


test('the advisor displays checked catalog credits from a synthetic provider turn', async ({ page }) => {
  await askInGeneralMode(page, 'How many credits is CS160?');
  const answer = page.getByTestId('answer');
  await expect(answer).toHaveAttribute('data-outcome', 'answered');
  await expect(answer.getByTestId('run-engine')).toContainText('CS160');
  await expect(answer.getByTestId('run-engine')).toContainText('4 credits');
});

test('the advisor keeps citations and a guide while dropping an unsupported credit claim', async ({ page }) => {
  await askInGeneralMode(page, 'What are the course registration rules?');
  const answer = page.getByTestId('answer');
  await expect(answer).toHaveAttribute('data-outcome', 'partial');
  const source = answer.getByTestId('source');
  await expect(source).toBeVisible();
  const cited = await source.innerText();
  await source.click();
  await expect(answer.getByTestId('citation')).toBeInViewport();
  await expect(answer.getByTestId('citation')).toHaveText(cited);
  await expect(answer.getByTestId('guide-link')).toBeVisible();
  await expect(answer).not.toContainText('999 credits');
});

test('after consent the advisor displays GPA computed by the rule engine', async ({ page }) => {
  test.slow();
  await openAdvisor(page);
  await importTranscript(page);
  await openPlan(page);
  await page.goto('/advisor');
  await page.getByTestId('agree').click();
  await page.getByTestId('question').fill('What is my GPA right now?');
  await page.getByTestId('send').click();
  const answer = page.getByTestId('answer');
  await expect(answer).toHaveAttribute('data-outcome', 'answered');
  await expect(answer.getByTestId('run-engine')).toContainText('8.7');
});
