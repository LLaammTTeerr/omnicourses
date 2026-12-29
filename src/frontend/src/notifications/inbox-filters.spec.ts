import { describe, expect, it } from 'vitest';
import { NOTIFICATION_KINDS, type NotificationFilter } from './api.js';
import { INBOX_FILTERS } from './inbox-filters.js';

describe('inbox filters', () => {
  it('put every notification kind under exactly one filter', () => {
    const filters: NotificationFilter[] = Object.values(INBOX_FILTERS);
    expect(filters.flatMap((filter) => filter.kinds ?? []).sort()).toEqual([...NOTIFICATION_KINDS].sort());
  });
});
