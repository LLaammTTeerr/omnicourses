import { FRONTEND_URL } from './environment.mjs';
import { expect, test, uncaughtErrorsIn } from './fixtures.ts';

const LEFT_UNCAUGHT = ['thrown later', 'rejected with no handler', 'thrown in a second page'];

test('a scenario sees every error a page of its context throws and nothing catches', async ({ browser }) => {
  const context = await browser.newContext({ baseURL: FRONTEND_URL });
  const errors = uncaughtErrorsIn(context);
  const page = await context.newPage();
  await page.goto('/');
  await page.evaluate(() => {
    setTimeout(() => {
      throw new Error('thrown later');
    });
    void Promise.reject(new Error('rejected with no handler'));
    try {
      throw new Error('caught');
    } catch (error) {
      return String(error);
    }
  });
  const second = await context.newPage();
  await second.goto('/');
  await second.evaluate(() => {
    setTimeout(() => {
      throw new Error('thrown in a second page');
    });
  });

  await expect.poll(() => LEFT_UNCAUGHT.filter((message) => errors().some((error) => error.includes(message)))).toEqual(LEFT_UNCAUGHT);
  expect(errors()).toHaveLength(LEFT_UNCAUGHT.length);
  await context.close();
});
