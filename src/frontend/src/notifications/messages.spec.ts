import { expect, it } from 'vitest';
import { age, dueLine, headline, NOTIFICATION_MESSAGES } from './messages.js';
import { notification, SOON } from './testing/fixtures.js';

it.each(['vi', 'en'] as const)('words every kind in %s so that it is still true weeks later', (lang) => {
  const kinds = Object.values(NOTIFICATION_MESSAGES[lang].kinds);
  expect(kinds.filter((title) => /today|soon|hôm nay|sắp/i.test(title))).toEqual([]);
});

it('names a notification whose school date was removed by its kind, with no due day', () => {
  const orphan = notification({ id: 'zz-orphan', kind: 'registration_soon' });
  expect(headline(orphan, 'en')).toBe(NOTIFICATION_MESSAGES.en.kinds.registration_soon);
  expect(dueLine(orphan, 'en')).toBe('');
});

it('tells the reminder from the opening of one registration by the day each asks for', () => {
  expect(dueLine(SOON, 'vi')).toBe('Mở ngày 9/12');
  expect(dueLine({ ...SOON, kind: 'registration_open' }, 'vi')).toBe('Đến hết 20/12');
});

it.each([
  ['now', '2026-12-02T12:00:20.000Z', /^1 ?m/],
  ['three hours later', '2026-12-02T15:10:00.000Z', /^3 ?h/],
  ['two days later', '2026-12-04T13:00:00.000Z', /^2 ?d/],
  ['two months later', '2027-02-02T12:00:00.000Z', /^2 Dec 2026$/],
])('gives the age of a notification in one short unit, %s', (_when, now, shown) => {
  expect(age('2026-12-02T12:00:00.000Z', 'en', Date.parse(now))).toMatch(shown);
});
