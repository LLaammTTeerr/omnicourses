import type { RouteLocationRaw } from 'vue-router';
import type { GroupId } from '../groups.js';
import type { IconName } from '../shell/icons.js';
import type { NotificationKind, NotificationLink } from './api.js';

export const LINK_ROUTES: Record<NotificationLink, RouteLocationRaw> = {
  calendar: { name: 'calendar' },
  planner: { name: 'plans' },
  audit: { name: 'audit' },
};

export const KIND_LOOK: Record<NotificationKind, { icon: IconName; group: GroupId }> = {
  registration_soon: { icon: 'calendar', group: 'elec' },
  registration_open: { icon: 'calendar', group: 'elec' },
  term_start: { icon: 'calendar', group: 'core' },
  transcript_changed: { icon: 'file', group: 'gen' },
};

const MAIN_BUTTON = 0;
export const opensElsewhere = (event: MouseEvent) => event.button !== MAIN_BUTTON || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey;
