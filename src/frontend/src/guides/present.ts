import type { IconName } from '../shell/icons.js';
import type { GuideGroup } from './api.js';

export const GUIDE_GROUP_ICONS: Record<GuideGroup, IconName> = {
  'accounts-and-portals': 'key',
  registration: 'edit',
  'timetable-and-exams': 'calendar',
  'tuition-and-fees': 'money',
  'records-and-certificates': 'file',
  scholarships: 'flag',
  'internship-and-thesis': 'book',
  graduation: 'cap',
};
