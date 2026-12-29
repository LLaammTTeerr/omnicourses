import { describe, expect, it } from 'vitest';
import { timeAgo } from './relative-time.js';

const NOW = Date.parse('2026-12-28T12:00:00.000Z');

describe('timeAgo', () => {
  it.each([
    ['2026-12-28T11:59:30.000Z', 'now', 'bây giờ'],
    ['2026-12-28T12:00:20.000Z', 'now', 'bây giờ'],
    ['2026-12-28T11:59:00.000Z', '1 minute ago', '1 phút trước'],
    ['2026-12-28T11:00:01.000Z', '59 minutes ago', '59 phút trước'],
    ['2026-12-28T10:00:00.000Z', '2 hours ago', '2 giờ trước'],
    ['2026-12-27T12:00:00.000Z', 'yesterday', 'Hôm qua'],
    ['2026-12-22T12:00:00.000Z', '6 days ago', '6 ngày trước'],
  ])('writes %s as "%s" and "%s"', (iso, english, vietnamese) => {
    expect(timeAgo(iso, 'en', NOW).toLowerCase()).toBe(english);
    expect(timeAgo(iso, 'vi', NOW).toLowerCase()).toBe(vietnamese.toLowerCase());
  });
});
