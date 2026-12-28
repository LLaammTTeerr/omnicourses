import { expect, test } from './fixtures.ts';
import { signUpAndOnboard } from './journeys.ts';

test('a student presses Ctrl+K, types a course code, presses Enter and lands on that course', async ({ page }) => {
  await signUpAndOnboard(page);
  await page.keyboard.press('Control+k');
  const search = page.getByRole('combobox', { name: 'Search' });
  await expect(search).toBeFocused();
  await search.fill('cs251');
  await expect(page.getByRole('option', { name: /^CS251/ })).toHaveAttribute('aria-selected', 'true');
  await search.press('Enter');
  await expect(page).toHaveURL(/\/explorer\?course=CS251$/);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByTestId('course-CS251').first()).toBeFocused();
});
