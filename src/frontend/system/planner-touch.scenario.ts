import { devices, type CDPSession, type Locator } from '@playwright/test';
import { expect, test } from './fixtures.ts';
import { addCourse, openPlan, signUpAndOnboard } from './journeys.ts';

const PHONE = devices['Pixel 7'];
const MOVES_PER_SLIDE = 10;
const SWIPE_PX = 160;
const SCROLL_ANCHORING_ROUNDING_PX = 2;

interface Point {
  x: number;
  y: number;
}

type TouchType = 'touchStart' | 'touchMove' | 'touchEnd';

test.use({ viewport: PHONE.viewport, deviceScaleFactor: PHONE.deviceScaleFactor, isMobile: PHONE.isMobile, hasTouch: PHONE.hasTouch, userAgent: PHONE.userAgent });
test.skip(({ browserName }) => browserName !== 'chromium', 'a touch drag needs Chromium’s Input.dispatchTouchEvent: page.touchscreen only taps, and Firefox has no isMobile');

function fingerOn(cdp: CDPSession) {
  const touch = (type: TouchType, touchPoints: Point[] = []) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
  return {
    press: (at: Point) => touch('touchStart', [at]),
    async slide(from: Point, to: Point): Promise<void> {
      for (let move = 1; move <= MOVES_PER_SLIDE; move++) {
        const done = move / MOVES_PER_SLIDE;
        await touch('touchMove', [{ x: from.x + (to.x - from.x) * done, y: from.y + (to.y - from.y) * done }]);
      }
    },
    lift: () => touch('touchEnd'),
  };
}

async function centreOf(target: Locator): Promise<Point> {
  await target.scrollIntoViewIfNeeded();
  const box = (await target.boundingBox())!;
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

const topOf = async (target: Locator) => (await target.boundingBox())!.y;
const testIdOf = async (target: Locator) => (await target.getAttribute('data-test'))!;

test('a student on a phone holds a course and drags it to the next term, and a quick swipe on it scrolls the plan instead', async ({ page }) => {
  await signUpAndOnboard(page);
  await openPlan(page);
  await addCourse(page, 'CS251');
  await page.getByTestId('add-row').click();
  const tile = page.getByTestId('tile-CS251');
  const bin = page.getByTestId('drop-bin');
  const terms = page.getByRole('list', { name: 'Terms' }).getByTestId(/^term-\d/);
  const source = page.getByTestId(await testIdOf(terms.filter({ has: tile })));
  const next = page.getByTestId(await testIdOf(source.locator('xpath=following-sibling::*[1]')));
  const finger = fingerOn(await page.context().newCDPSession(page));

  const grabbed = await centreOf(tile);
  await finger.press(grabbed);
  await expect(bin).toBeVisible();
  const dropAt = await centreOf(next);
  const sourceTop = await topOf(source);
  await finger.slide(grabbed, dropAt);
  await expect(next).toHaveClass(/\bover\b/);
  expect(Math.abs((await topOf(source)) - sourceTop)).toBeLessThan(SCROLL_ANCHORING_ROUNDING_PX);
  const saving = page.waitForResponse((response) => response.request().method() === 'PUT' && response.url().endsWith('/placements'));
  await finger.lift();
  await expect(source.getByTestId('tile-CS251')).toHaveCount(0);
  await expect(next.getByTestId('tile-CS251')).toBeVisible();
  expect((await saving).ok()).toBe(true);

  const swipeFrom = await centreOf(tile);
  const tileTop = await topOf(tile);
  await finger.press(swipeFrom);
  await finger.slide(swipeFrom, { x: swipeFrom.x, y: swipeFrom.y + SWIPE_PX });
  await expect(bin).toHaveCount(0);
  await expect.poll(() => topOf(tile)).toBeGreaterThan(tileTop + SWIPE_PX / 2);
  await finger.lift();
  await expect(next.getByTestId('tile-CS251')).toBeVisible();

  await page.reload();
  await expect(next.getByTestId('tile-CS251')).toBeVisible();
});
