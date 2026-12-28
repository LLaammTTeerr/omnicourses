import { expect, it } from 'vitest';
import { NOTIFICATION_MESSAGES } from './messages.js';

it.each(['vi', 'en'] as const)('words every kind in %s so that it is still true weeks later', (lang) => {
  const kinds = Object.values(NOTIFICATION_MESSAGES[lang].kinds);
  expect(kinds.filter((title) => /today|soon|hôm nay|sắp/i.test(title))).toEqual([]);
});
