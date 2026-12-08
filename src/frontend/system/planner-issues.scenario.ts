import type { Page } from '@playwright/test';
import { makeAdmin } from './admin-journeys.ts';
import { expect, test } from './fixtures.ts';
import { addCourse, importTranscript, openPlan, PASSED_COURSE, signUpAndOnboard } from './journeys.ts';

const CURRICULUM = '/admin/curriculum';
const OFFERING_TERMS_TEST_COURSE = 'CS163';
const OFFERING_TERMS_COURSE_BY_PROJECT: Record<string, string> = {
  chromium: 'CS163',
  firefox: 'CS201',
  webkit: 'CS202',
};
const ALL_TERM_NUMBERS = [1, 2, 3];
const MAXIMUM_TERM_CREDITS = 22;
const OVERLOADING_COURSES = ['CS160', 'CS163', 'CS201', 'CS202', 'CS250', 'CS300'];
const COURSE_CREDITS = 4;

async function saveOfferingTerms(page: Page, code: string, terms: readonly number[]): Promise<void> {
  await page.goto(CURRICULUM);
  await page.getByTestId('group-row').first().getByTestId('group-open').click();
  const row = page.locator(`[data-test="course-row"][data-course="${code}"]`);
  await row.getByTestId('edit-terms').click();
  const dialog = page.getByTestId('terms-dialog');
  for (const term of ALL_TERM_NUMBERS) {
    const box = dialog.getByTestId(`term-${term}`);
    if (terms.includes(term)) await box.check();
    else await box.uncheck();
  }
  await dialog.getByTestId('dialog-save').click();
  await expect(dialog).toBeHidden();
}

async function currentTermNumber(page: Page): Promise<number> {
  const firstRow = page.locator('section[data-test^="term-"]').first();
  await expect(firstRow).toBeVisible();
  const key = await firstRow.getAttribute('data-test');
  return Number(key!.split('-').at(-1));
}

test('a student sees a course placed in a term where it is not taught', async ({ page }) => {
  const course = OFFERING_TERMS_COURSE_BY_PROJECT[test.info().project.name] ?? OFFERING_TERMS_TEST_COURSE;
  await makeAdmin(page, 'program_admin');
  await openPlan(page);
  const currentTerm = await currentTermNumber(page);
  const offeredTerm = currentTerm === 1 ? 2 : 1;
  await saveOfferingTerms(page, course, [offeredTerm]);
  try {
    await openPlan(page);
    await addCourse(page, course);

    await expect(
      page
        .getByTestId('issue-violation')
        .filter({ hasText: `${course} is not taught in term ${currentTerm}; it is taught in term ${offeredTerm}.` }),
    ).toBeVisible();
  } finally {
    await saveOfferingTerms(page, course, []);
  }
});

test('a student sees a term above the credit cap', async ({ page }) => {
  await signUpAndOnboard(page);
  await openPlan(page);
  for (const code of OVERLOADING_COURSES) await addCourse(page, code);

  const held = OVERLOADING_COURSES.length * COURSE_CREDITS;
  await expect(
    page
      .getByTestId('issue-flag')
      .filter({ hasText: `${held} credits, above the maximum of ${MAXIMUM_TERM_CREDITS}. A petition can allow it.` }),
  ).toBeVisible();
});

test('a student sees that a course is already passed before the term it is planned in', async ({ page }) => {
  await signUpAndOnboard(page);
  await importTranscript(page, PASSED_COURSE);
  await openPlan(page);
  await addCourse(page, 'CS251');

  await expect(
    page
      .getByTestId('issue-flag')
      .filter({ hasText: 'CS251 is already passed before this term: taking it again improves the grade.' }),
  ).toBeVisible();
});
