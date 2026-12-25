import { isCalendarDate } from '../common/field-validators.js';
import {
  GUIDE_CHECKER_MAX,
  GUIDE_GROUPS,
  GUIDE_ID,
  GUIDE_ID_MAX,
  GUIDE_LANGS,
  GUIDE_STATUSES,
  GUIDE_TITLE_MAX,
  type GuideFile,
  textKey,
} from './guide-file.js';
import type { GuideCitationDto, GuideLinkDto } from './guides.dto.js';

export type LoadableGuideFile =
  | (GuideFile & { status: 'draft' })
  | (GuideFile & { status: 'withdrawn' })
  | (GuideFile & { status: 'published'; lastChecked: NonNullable<GuideFile['lastChecked']> });

interface TextRule {
  required?: true;
  prose?: true;
  address?: 'site' | 'link';
  maxLength?: number;
}

type EveryMember<Union> = (Union extends unknown ? (member: Union) => void : never) extends (every: infer Intersection) => void ? Intersection : never;

export type TextRules<T> = EveryMember<
  T extends string ? TextRule : T extends readonly (infer Item)[] ? TextRules<Item> : { [Field in keyof T]-?: TextRules<NonNullable<T[Field]>> }
>;

const PROSE: TextRule = { required: true, prose: true };
const OPTIONAL_PROSE: TextRule = { prose: true };
const NAME: TextRule = { required: true };
const SITE_ADDRESS: TextRule = { required: true, address: 'site' };
const LINK_ADDRESS: TextRule = { required: true, address: 'link' };
const NOT_SHOWN: TextRule = {};

const LINK: TextRules<GuideLinkDto> = { label: PROSE, url: LINK_ADDRESS };
const CITATION: TextRules<GuideCitationDto> = { document: NAME, clause: NAME, url: SITE_ADDRESS };
const GUIDE_TEXTS: TextRules<Omit<GuideFile, 'id' | 'lang' | 'status' | 'version' | 'lastChecked' | 'group'>> = {
  changeNote: NAME,
  title: { ...PROSE, maxLength: GUIDE_TITLE_MAX },
  summary: PROSE,
  when: { text: PROSE, announcement: LINK },
  appliesTo: PROSE,
  portal: { name: NAME, url: SITE_ADDRESS, account: PROSE },
  keywords: OPTIONAL_PROSE,
  prepare: { text: PROSE, link: LINK },
  steps: { text: PROSE, link: LINK },
  notes: { text: PROSE, source: { kind: NOT_SHOWN, ...CITATION } },
  citations: CITATION,
  ifPortalDown: OPTIONAL_PROSE,
  portals: { name: NAME, url: SITE_ADDRESS, purpose: PROSE, account: PROSE },
  related: LINK,
};

const CREDIT_NUMBER = /\d(?:\s*|\p{Pd})(?:tín chỉ|tc\b|credits?\b)/iu;
const TYPED_DATE = /\b\d{1,2}\/\d{1,2}\b|\b\d{4}-\d{2}-\d{2}\b/u;
const DRAFTING_MARK = /\[CHECK\b/iu;
const DRAFTING_MARK_PROBLEM = 'still holds a [CHECK] mark; confirm it on the portal, then remove the mark';

const HTTPS_URL = /^https:\/\/\S+$/;
const APP_PATH = /^\/(?![/\\])[^\s\\]*$/;
const GUIDE_PATH = /^\/guides\/([^/?#]+)/;
const isHttpsUrl = (url: string) => HTTPS_URL.test(url) && URL.canParse(url);
const isSafeUrl = (url: string) => isHttpsUrl(url) || APP_PATH.test(url);
const hostsOf = (urls: string[]): string[] => urls.filter((url) => URL.canParse(url)).map((url) => new URL(url).host);
const oneOf = (values: readonly string[]) => `${values.slice(0, -1).join(', ')} or ${values.at(-1)}`;
const isLongerThan = (text: string, max: number) => [...text].length > max;

interface GuideTextAt {
  field: string;
  text: string;
  rule: TextRule;
}

interface TextCheck {
  fails: (at: GuideTextAt) => boolean | undefined;
  problem: string | ((rule: TextRule) => string);
}

const ADDRESS_CHECKS: TextCheck[] = [
  { fails: ({ text, rule }) => rule.address === 'link' && text !== '' && !isSafeUrl(text), problem: 'must be an https address or an OmniCourse path starting with /' },
  { fails: ({ text, rule }) => rule.address === 'site' && text !== '' && !isHttpsUrl(text), problem: 'must be an https address' },
];

const PUBLISHED_CHECKS: TextCheck[] = [
  { fails: ({ text, rule }) => rule.required && !text.trim(), problem: 'is required' },
  { fails: ({ text, rule }) => rule.maxLength !== undefined && isLongerThan(text, rule.maxLength), problem: ({ maxLength }) => `must be at most ${maxLength} characters` },
  { fails: ({ text }) => DRAFTING_MARK.test(text), problem: DRAFTING_MARK_PROBLEM },
  { fails: ({ text, rule }) => rule.prose && CREDIT_NUMBER.test(text.normalize()), problem: 'types a credit number; cite the clause instead (AGENTS.md hard rule 1)' },
  { fails: ({ text, rule }) => rule.prose && TYPED_DATE.test(text), problem: "types a date; link the school's announcement instead (guides plan §3 rule 4)" },
];

type RuleTree = TextRule | { [field: string]: RuleTree };

function textsUnder(value: unknown, rules: RuleTree, field = ''): GuideTextAt[] {
  if (typeof value === 'string') return [{ field, text: value, rule: rules as TextRule }];
  if (Array.isArray(value)) return value.flatMap((item, i) => textsUnder(item, rules, `${field}[${i}]`));
  if (typeof value !== 'object' || value === null) return [];
  return Object.entries(rules).flatMap(([name, rule]) => textsUnder(value[name as keyof typeof value], rule as RuleTree, field ? `${field}.${name}` : name));
}

const textsOf = (file: GuideFile): GuideTextAt[] => textsUnder(file, GUIDE_TEXTS);

function textProblems(texts: GuideTextAt[], checks: TextCheck[]): string[] {
  return checks.flatMap(({ fails, problem }) =>
    texts.filter(fails).map(({ field, rule }) => `${field} ${typeof problem === 'string' ? problem : problem(rule)}`),
  );
}

export function validateGuideFile(file: GuideFile, today: string): string[] {
  const problems = [...identityProblems(file), ...textProblems(textsOf(file), ADDRESS_CHECKS)];
  if (file.status === 'published') problems.push(...publishedProblems(file, today));
  return problems.map((problem) => `${textKey(file)}: ${problem}`);
}

function identityProblems(file: GuideFile): string[] {
  return [
    ...(!GUIDE_ID.test(file.id) || file.id.length > GUIDE_ID_MAX ? [`id must be lower-case words joined by hyphens, at most ${GUIDE_ID_MAX} characters`] : []),
    ...(GUIDE_LANGS.includes(file.lang) ? [] : [`lang must be ${oneOf(GUIDE_LANGS)}`]),
    ...(GUIDE_STATUSES.includes(file.status) ? [] : [`status must be ${oneOf(GUIDE_STATUSES)}`]),
    ...(GUIDE_GROUPS.includes(file.group) ? [] : [`group must be one of ${GUIDE_GROUPS.join(', ')}`]),
    ...(Number.isInteger(file.version) && file.version >= 1 ? [] : ['version must be a whole number from 1']),
  ];
}

function publishedProblems(file: GuideFile, today: string): string[] {
  return [
    ...lastCheckedProblems(file.lastChecked, today),
    ...textProblems(textsOf(file), PUBLISHED_CHECKS),
    ...(!file.keywords.length || file.keywords.some((k) => !k.trim()) ? ['keywords needs at least one word, and no empty ones'] : []),
    ...(file.steps.length ? [] : ['steps needs at least one step']),
  ];
}

function lastCheckedProblems(lastChecked: GuideFile['lastChecked'], today: string): string[] {
  if (!lastChecked) return ['lastChecked is required: the date and the name of whoever followed the guide on the portal'];
  return [
    ...lastCheckedDateProblems(lastChecked.on, today),
    ...(lastChecked.by.trim() ? [] : ['lastChecked.by is required']),
    ...(DRAFTING_MARK.test(lastChecked.by) ? [`lastChecked.by ${DRAFTING_MARK_PROBLEM}`] : []),
    ...(isLongerThan(lastChecked.by, GUIDE_CHECKER_MAX) ? [`lastChecked.by must be at most ${GUIDE_CHECKER_MAX} characters`] : []),
  ];
}

function lastCheckedDateProblems(on: string, today: string): string[] {
  if (!isCalendarDate(on)) return ['lastChecked.on must be a date written YYYY-MM-DD'];
  return on > today ? [`lastChecked.on is after today (${today}): write the day someone followed the guide on the portal`] : [];
}

export function validateGuideSet(files: GuideFile[], today: string): string[] {
  const problems = files.flatMap((file) => validateGuideFile(file, today));
  const byKey = new Map<string, GuideFile>();
  for (const file of files) {
    const key = textKey(file);
    if (byKey.has(key)) problems.push(`${key}: two files have this id and language`);
    byKey.set(key, file);
  }
  for (const vi of files.filter((f) => f.lang === 'vi')) {
    const en = byKey.get(textKey({ id: vi.id, lang: 'en' }));
    if (!en) continue;
    if (en.group !== vi.group) problems.push(`${vi.id}: the vi and en files must have the same group`);
    if (vi.status === 'published' && en.status === 'published' && vi.portal.url !== en.portal.url) {
      problems.push(`${vi.id}: the vi and en files must link the same portal.url`);
    }
  }
  return [...problems, ...linksToUnpublishedGuides(files), ...portalsMissingFromBoard(files)];
}

export function parseGuideSet(files: GuideFile[], today: string): { files: LoadableGuideFile[] } | { problems: string[] } {
  const problems = validateGuideSet(files, today);
  return problems.length ? { problems } : { files: files as LoadableGuideFile[] };
}

function linksToUnpublishedGuides(files: GuideFile[]): string[] {
  const published = files.filter((f) => f.status === 'published');
  const readable = new Set(published.map((f) => f.id));
  return published.flatMap((file) =>
    textsOf(file)
      .map(({ field, text, rule }) => ({ field, id: rule.address === 'link' ? GUIDE_PATH.exec(text)?.[1] : undefined }))
      .filter(({ id }) => id !== undefined && !readable.has(id))
      .map(({ field, id }) => `${textKey(file)}: ${field} opens the guide ${id}, which is not published in any language`),
  );
}

export function portalsMissingFromBoard(files: GuideFile[]): string[] {
  const published = files.filter((f) => f.status === 'published');
  const board = new Set(hostsOf(published.flatMap((f) => f.portals ?? []).map((p) => p.url)));
  if (!board.size) return [];
  return published
    .filter((f) => !f.portals)
    .flatMap((f) => hostsOf([f.portal.url]).filter((host) => !board.has(host)).map((host) => `${textKey(f)}: ${host} is not on the portal board`));
}
