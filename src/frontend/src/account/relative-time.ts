import { LANGUAGES, type Lang } from '../locale.js';

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

export function timeAgo(iso: string, lang: Lang, now = Date.now()): string {
  const format = new Intl.RelativeTimeFormat(LANGUAGES[lang].tag, { numeric: 'auto' });
  const passed = Math.max(0, now - Date.parse(iso));
  if (passed < MINUTE_MS) return format.format(0, 'second');
  if (passed < HOUR_MS) return format.format(-Math.floor(passed / MINUTE_MS), 'minute');
  if (passed < DAY_MS) return format.format(-Math.floor(passed / HOUR_MS), 'hour');
  return format.format(-Math.floor(passed / DAY_MS), 'day');
}
