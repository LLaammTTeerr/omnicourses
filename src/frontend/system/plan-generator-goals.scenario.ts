import { currentTermNow } from '../src/terms.ts';
import { API_URL } from './environment.mjs';
import { expect, test } from './fixtures.ts';
import { importTranscript, signUpAndOnboard } from './journeys.ts';

test('a student sees that the generator caps an oversized credit goal', async ({ page }) => {
  await signUpAndOnboard(page);
  await page.goto('/plans/generate');
  await page.getByLabel('Credits per term', { exact: true }).fill('99');
  await page.getByRole('button', { name: 'Generate plan', exact: true }).click();
  await expect(page.getByTestId('unmet-goal').filter({ hasText: 'Your goal of 99 credits exceeds' })).toBeVisible();
});

test('a student sees a warning when the generator keeps a goal below the minimum load', async ({ page }) => {
  await signUpAndOnboard(page);
  await page.goto('/plans/generate');
  await page.getByLabel('Credits per term', { exact: true }).fill('8');
  await page.getByRole('button', { name: 'Generate plan', exact: true }).click();
  await expect(page.getByTestId('unmet-goal').filter({ hasText: 'Your goal of 8 credits is below' })).toBeVisible();
});

test('a student sees the first available graduation goal is out of reach without a transcript', async ({ page }) => {
  await signUpAndOnboard(page);
  await page.goto('/plans/generate');
  await page.getByRole('combobox', { name: 'Graduation goal' }).click();
  await page.getByRole('option').nth(1).click();
  await page.getByRole('button', { name: 'Generate plan', exact: true }).click();
  await expect(page.getByTestId('unmet-goal').filter({ hasText: 'The earliest you can take CS468 is' })).toBeVisible();
});

test('a student sees an in-progress course kept in the current term of a generated plan', async ({ page }) => {
  await signUpAndOnboard(page);
  const { year, number } = currentTermNow();
  await importTranscript(page, [`${year}-${number}`, 'CS251', 'Synthetic course', '4', 'In progress'].join('\t'));
  await page.goto('/plans/generate');
  await page.getByRole('button', { name: 'Generate plan', exact: true }).click();
  const course = page.getByTestId(`generated-term-${year}-${number}`).getByTestId('generated-placement').filter({ hasText: 'CS251' });
  await expect(course).toHaveCount(1);
  await expect(course).toContainText('You are taking this course now');
});


test('the generator rejects inconsistent preferences and an out-of-window graduation goal', async ({ page }) => {
  await signUpAndOnboard(page);
  const token = await page.evaluate(() => sessionStorage.getItem('omnicourse.session'));
  expect(token).toBeTruthy();
  const headers = { Authorization: `Bearer ${token}` };
  const goal = { targetGraduationTerm: null, creditsPerTerm: null, coursesToTake: [], coursesToAvoid: [] };
  const scenarios = [
    { data: { ...goal, coursesToTake: ['CS160'], coursesToAvoid: ['CS160'] }, code: 'validation_failed', field: 'coursesToAvoid' },
    { data: { ...goal, targetGraduationTerm: { year: currentTermNow().year - 2, number: 1 } }, code: 'validation_failed', field: 'targetGraduationTerm' },
    { data: { ...goal, coursesToTake: ['PA5UNKNOWN'] }, code: 'unknown_course', field: null },
  ];
  for (const { data, code, field } of scenarios) {
    const result = await page.request.post(`${API_URL}/plans/generate`, { headers, data });
    expect(result.status()).toBe(400);
    const problem = await result.json();
    expect(problem.code).toBe(code);
    if (field) expect(problem.fieldErrors).toEqual(expect.arrayContaining([expect.objectContaining({ field })]));
  }
});

test('the generator schedules the requested capstone courses in prerequisite order', async ({ page }) => {
  await signUpAndOnboard(page);
  const token = await page.evaluate(() => sessionStorage.getItem('omnicourse.session'));
  expect(token).toBeTruthy();
  const result = await page.request.post(`${API_URL}/plans/generate`, {
    headers: { Authorization: `Bearer ${token}` },
    data: { targetGraduationTerm: null, creditsPerTerm: null, coursesToTake: ['CS469', 'CS470'], coursesToAvoid: [] },
  });
  expect(result.status()).toBe(200);
  const { terms } = await result.json() as { terms: { placements: { courseCode?: string }[] }[] };
  const first = terms.findIndex((term) => term.placements.some(({ courseCode }) => courseCode === 'CS469'));
  const second = terms.findIndex((term) => term.placements.some(({ courseCode }) => courseCode === 'CS470'));
  expect(first).toBeGreaterThanOrEqual(0);
  expect(second).toBeGreaterThan(first);
});
