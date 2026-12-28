import type { RouteLocationRaw } from 'vue-router';
import type { IconName } from '../shell/icons.js';
import type { NotificationKind, NotificationLink } from './api.js';

export const LINK_ROUTES: Record<NotificationLink, RouteLocationRaw> = {
  calendar: { name: 'calendar' },
  planner: { name: 'plans' },
  audit: { name: 'audit' },
};

export const LINK_ICONS: Record<NotificationLink, IconName> = {
  calendar: 'calendar',
  planner: 'columns',
  audit: 'cap',
};

export const KIND_ICONS: Record<NotificationKind, IconName> = {
  registration_soon: 'clock',
  registration_open: 'edit',
  term_start: 'calendar',
  transcript_changed: 'file',
};

const MAIN_BUTTON = 0;
export const opensElsewhere = (event: MouseEvent) => event.button !== MAIN_BUTTON || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey;
