import type { Page } from '@playwright/test';
import { addSyntheticGroup, makeCurriculumEditor, openGroup, removeSyntheticGroup, saveOfferingTerms } from './admin-journeys.ts';
import { expect, test } from './fixtures.ts';
import { addCourse, importTranscript, openPlan, PASSED_COURSE, signUpAndOnboard } from './journeys.ts';

const MAXIMUM_TERM_CREDITS = 22;
const OVERLOADING_COURSES = ['CS160', 'CS163', 'CS201', 'CS202', 'CS250', 'CS300'];
const COURSE_CREDITS = 4;

async function firstTermNumber(page: Page): Promise<number> {
  const firstRow = page.getByRole('list', { name: 'Terms' }).getByTestId(/^term-\d/).first();
  await expect(firstRow).toBeVisible();
  const key = await firstRow.getAttribute('data-test');
  return Number(key!.split('-').at(-1));
}

const anotherTerm = (term: number): number => (term === 1 ? 2 : 1);

test('a student sees a course placed in a term where it is not taught', async ({ page }) => {
  await makeCurriculumEditor(page);
  const group = await addSyntheticGroup(page, 1);
  try {
    const course = group.codes[0]!;
    await openPlan(page);
    const placedTerm = await firstTermNumber(page);
    const offeredTerm = anotherTerm(placedTerm);
    await openGroup(page, group.name);
    await saveOfferingTerms(page, course, [offeredTerm]);

    await openPlan(page);
    await addCourse(page, course);

    await expect(
      page
        .getByTestId('issue-violation')
        .filter({ hasText: `${course} is not taught in term ${placedTerm}; it is taught in term ${offeredTerm}.` }),
    ).toBeVisible();
  } finally {
    await removeSyntheticGroup(page, group);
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
