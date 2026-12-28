import { GROUP_IDS, type GroupId } from '../groups.js';
import type { Lang } from '../locale.js';
import type { Course, RequirementGroup } from './api.js';

export const courseName = (course: { nameVi: string; nameEn: string | null }, lang: Lang): string => (lang === 'en' && course.nameEn) || course.nameVi;

export const courseNamesByCode = (groups: readonly { courses: readonly Pick<Course, 'code' | 'nameVi' | 'nameEn'>[] }[], lang: Lang): Map<string, string> =>
  new Map(groups.flatMap(({ courses }) => courses.map((course) => [course.code, courseName(course, lang)] as const)));

export const localGroupName = (group: { name: string; nameEn: string | null }, lang: Lang): string => (lang === 'en' && group.nameEn) || group.name;

export const localGroupNotes = (group: { officialNotes: string | null; officialNotesEn: string | null }, lang: Lang): string | null =>
  (lang === 'en' && group.officialNotesEn) || group.officialNotes;

export interface OptionProgress {
  courseCodes: readonly string[];
  left: readonly string[];
  started: boolean;
}

const OPTION_WORDS: Record<Lang, { complete: string; or: string; pass: string; finish: string; orElse: string }> = {
  vi: { complete: 'Hoàn thành một phương án', or: ' hoặc ', pass: 'đạt', finish: 'để xong', orElse: ', hoặc ' },
  en: { complete: 'Complete one option', or: ' or ', pass: 'pass', finish: 'to finish', orElse: ', or ' },
};

const courseSet = (codes: readonly string[]): string => codes.join(' + ');

export const optionChoices = (options: readonly (readonly string[])[], lang: Lang): string => options.map(courseSet).join(OPTION_WORDS[lang].or);

export const completeOption = (options: readonly (readonly string[])[], lang: Lang): string => `${OPTION_WORDS[lang].complete}: ${optionChoices(options, lang)}`;

export function finishOption(options: readonly OptionProgress[], lang: Lang): string {
  if (!options.some((option) => option.started)) return completeOption(options.map((option) => option.courseCodes), lang);
  const words = OPTION_WORDS[lang];
  const steps = [...options]
    .sort((a, b) => Number(b.started) - Number(a.started))
    .map(({ courseCodes, left }) =>
      left.length < courseCodes.length ? `${words.pass} ${courseSet(left)} ${words.finish} ${courseSet(courseCodes)}` : `${words.pass} ${courseSet(courseCodes)}`,
    );
  const sentence = steps.join(words.orElse);
  return sentence.charAt(0).toLocaleUpperCase(lang) + sentence.slice(1);
}

export function fold(text: string): string {
  return text.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[đĐ]/g, 'd').toLowerCase();
}

const DASHES = /[\p{Pd}\u2212]/gu;
const APOSTROPHES = /['`´‘’ʼ′＇]/g;

const foldForSearch = (text: string): string => fold(text).replace(DASHES, ' ').replace(APOSTROPHES, '');

export function matches(query: string, ...texts: (string | null)[]): boolean {
  const haystack = foldForSearch(texts.filter(Boolean).join(' '));
  return foldForSearch(query).split(/\s+/).filter(Boolean).every((word) => haystack.includes(word));
}

type Heading = Pick<RequirementGroup, 'name' | 'kind'>;

const COLOUR_RULES: [RegExp, GroupId | ((group: Heading) => GroupId)][] = [
  [/non computer science|ngoai khoa hoc may tinh/, 'gen'],
  [/tot nghiep|graduation|thesis|khoa luan/, 'thesis'],
  [/physics|vat ly/, 'phys'],
  [/math|toan/, 'math'],
  [/english|tieng anh/, 'eng'],
  [/chinh tri|politic|phap luat/, 'pol'],
  [/computer science|tin hoc|cong nghe thong tin/, (group) => (group.kind === 'elective' ? 'elec' : 'core')],
];

export function groupColour(group: Heading): GroupId {
  const name = fold(group.name);
  for (const [pattern, colour] of COLOUR_RULES) {
    if (pattern.test(name)) return typeof colour === 'function' ? colour(group) : colour;
  }
  return group.kind === 'elective' ? 'elec' : 'core';
}

export function orderGroups<T extends Heading>(groups: readonly T[]): T[] {
  const rank = (group: T) => GROUP_IDS.indexOf(groupColour(group));
  return [...groups].sort((a, b) => rank(a) - rank(b) || (a.kind === b.kind ? 0 : a.kind === 'compulsory' ? -1 : 1) || a.name.localeCompare(b.name, 'vi'));
}
