import type { NotificationFilter } from './api.js';

export const INBOX_FILTERS = {
  all: {},
  unread: { unread: true },
  registration: { kinds: ['registration_soon', 'registration_open'] },
  term: { kinds: ['term_start'] },
  transcript: { kinds: ['transcript_changed'] },
} satisfies Record<string, NotificationFilter>;

export type NotificationFilterKey = keyof typeof INBOX_FILTERS;
