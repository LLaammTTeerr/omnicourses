import type { GuideBoardPortalDto, GuideCitationDto, GuideItemDto, GuideLinkDto, GuidePortalDto, GuideWhenDto } from './guides.dto.js';

export const GUIDE_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const GUIDE_ID_MAX = 64;
export const GUIDE_TITLE_MAX = 200;
export const GUIDE_CHECKER_MAX = 100;

export const GUIDE_LANGS = ['vi', 'en'] as const;
export type GuideLang = (typeof GUIDE_LANGS)[number];

export const STORED_GUIDE_STATUSES = ['published', 'withdrawn'] as const;
export const GUIDE_STATUSES = ['draft', ...STORED_GUIDE_STATUSES] as const;
export type GuideStatus = (typeof GUIDE_STATUSES)[number];

export const GUIDE_GROUPS = [
  'accounts-and-portals',
  'registration',
  'timetable-and-exams',
  'tuition-and-fees',
  'records-and-certificates',
  'scholarships',
  'internship-and-thesis',
  'graduation',
] as const;
export type GuideGroup = (typeof GUIDE_GROUPS)[number];

type GuideNoteSource = ({ kind: 'regulation' } & GuideCitationDto) | { kind: 'team' };

export interface GuideFile {
  id: string;
  lang: GuideLang;
  status: GuideStatus;
  version: number;
  changeNote: string;
  lastChecked: { on: string; by: string } | null;
  group: GuideGroup;
  title: string;
  keywords: string[];
  summary: string;
  when: GuideWhenDto;
  appliesTo: string;
  portal: GuidePortalDto;
  prepare?: GuideItemDto[];
  steps: GuideItemDto[];
  notes?: { text: string; source: GuideNoteSource }[];
  citations?: GuideCitationDto[];
  ifPortalDown?: string;
  related?: GuideLinkDto[];
  portals?: GuideBoardPortalDto[];
}

export const NEVER_CHECKED_ON = '1970-01-01';
export const NEVER_CHECKED: Readonly<Record<GuideLang, NonNullable<GuideFile['lastChecked']>>> = {
  vi: { on: NEVER_CHECKED_ON, by: 'chưa có ai' },
  en: { on: NEVER_CHECKED_ON, by: 'nobody yet' },
};

export const textKey = (text: { id: string; lang: string }): string => `${text.id}.${text.lang}`;

const COLUMN_FIELDS = ['id', 'lang', 'status', 'version', 'changeNote', 'lastChecked', 'group', 'title', 'keywords'] as const;

export type GuideContent = Omit<GuideFile, (typeof COLUMN_FIELDS)[number]>;

export function contentOf(file: GuideFile): GuideContent {
  const columns: readonly string[] = COLUMN_FIELDS;
  return Object.fromEntries(Object.entries(file).filter(([field]) => !columns.includes(field))) as GuideContent;
}
