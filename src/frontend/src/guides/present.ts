import type { GroupId } from '../groups.js';
import type { IconName } from '../shell/icons.js';
import type { GuideGroup } from './api.js';

export const BOARD_GUIDE_ID = 'accounts-and-portals';
export const BOARD_ICON: IconName = 'globe';

export const GUIDE_GROUP_ICONS: Record<GuideGroup, IconName> = {
  'accounts-and-portals': 'shield',
  registration: 'columns',
  'timetable-and-exams': 'calendar',
  'tuition-and-fees': 'money',
  'records-and-certificates': 'file',
  scholarships: 'cap',
  'internship-and-thesis': 'book',
  graduation: 'flag',
};

export const GUIDE_GROUP_COLOURS: Record<GuideGroup, GroupId | null> = {
  'accounts-and-portals': null,
  registration: 'core',
  'timetable-and-exams': 'phys',
  'tuition-and-fees': 'eng',
  'records-and-certificates': 'math',
  scholarships: 'pol',
  'internship-and-thesis': 'elec',
  graduation: 'gen',
};

const TRAILING_GLOSS = /\(([^()]+)\)\s*$/;
const PORTAL_PAGE_SEPARATOR = ':';

export function portalLabel(name: string): string {
  const gloss = TRAILING_GLOSS.exec(name)?.[1]?.trim();
  return gloss ? gloss.charAt(0).toLocaleUpperCase() + gloss.slice(1) : name;
}

export const portalSiteLabel = (name: string): string => portalLabel(name).split(PORTAL_PAGE_SEPARATOR)[0]!.trim();

const NEVER_CHECKED_ON = '1970-01-01';
export const neverChecked = (lastCheckedOn: string): boolean => lastCheckedOn.startsWith(NEVER_CHECKED_ON);
