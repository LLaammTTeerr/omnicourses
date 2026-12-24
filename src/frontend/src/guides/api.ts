import type { GuideDto, GuideLinkDto, GuideListDto, GuideListItemDto, GuideListTextDto, GuideNoteSourceDto, GuidePortalDto, GuideTextDto, GuideTextsDto } from '../api-contract.generated.js';
import { HttpError, request, segment } from '../api.js';

export type GuideGroup = GuideDto['group'];
export const GUIDE_GROUPS = [
  'accounts-and-portals',
  'registration',
  'timetable-and-exams',
  'tuition-and-fees',
  'records-and-certificates',
  'scholarships',
  'internship-and-thesis',
  'graduation',
] as const satisfies readonly GuideGroup[];

export type GuideLang = keyof GuideTextsDto;
export const GUIDE_LANGS = ['vi', 'en'] as const satisfies readonly GuideLang[];
export type GuideTexts<T> = Partial<Record<GuideLang, T>>;

export type GuideLink = GuideLinkDto;
export type GuidePortal = GuidePortalDto;
export type GuideListText = GuideListTextDto;
export type GuideListItem = GuideListItemDto;

export type GuideNoteSource = (Required<GuideNoteSourceDto> & { kind: 'regulation' }) | { kind: 'team' };

export interface GuideText extends Omit<GuideTextDto, 'notes'> {
  notes: { text: string; source: GuideNoteSource }[];
}

export interface Guide extends Omit<GuideDto, 'texts'> {
  texts: GuideTexts<GuideText>;
}

export async function fetchGuides(): Promise<GuideListItem[]> {
  return (await request<GuideListDto>('GET', '/guides')).guides;
}

export async function fetchGuide(id: string): Promise<Guide | null> {
  try {
    return await request<Guide>('GET', `/guides/${segment(id)}`);
  } catch (e) {
    if (e instanceof HttpError && e.status === 404) return null;
    throw e;
  }
}
