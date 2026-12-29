import { LANGUAGES, type Lang } from '../locale.js';
import type { IconName } from '../shell/icons.js';
import type { Term } from '../terms.js';

export type CourseStateTone = 'none' | 'ok' | 'info' | 'warn' | 'bad' | 'failed';

const LOOK = {
  notTaken: { tone: 'none', icon: null },
  inProgress: { tone: 'info', icon: 'clock' },
  passed: { tone: 'ok', icon: 'check' },
  retaken: { tone: 'ok', icon: 'check' },
  exempt: { tone: 'ok', icon: 'check' },
  failed: { tone: 'failed', icon: 'x' },
  locked: { tone: 'warn', icon: 'lock' },
  notCounted: { tone: 'none', icon: 'minus' },
  elsewhere: { tone: 'none', icon: 'right' },
  planned: { tone: 'none', icon: 'calendar' },
  slot: { tone: 'none', icon: 'plus' },
  retake: { tone: 'info', icon: 'refresh' },
  needs: { tone: 'bad', icon: 'lock' },
  notOffered: { tone: 'bad', icon: 'alert' },
  tooEarly: { tone: 'bad', icon: 'alert' },
  notAfter: { tone: 'bad', icon: 'alert' },
  creditsShort: { tone: 'bad', icon: 'alert' },
  placedTwice: { tone: 'bad', icon: 'copy' },
  alreadyPassed: { tone: 'warn', icon: 'refresh' },
  alreadyTaking: { tone: 'warn', icon: 'refresh' },
  noResult: { tone: 'warn', icon: 'info' },
  creditsUnknown: { tone: 'none', icon: 'info' },
} as const satisfies Record<string, { tone: CourseStateTone; icon: IconName | null }>;

export type CourseStateKind = keyof typeof LOOK;
export const COURSE_STATE_KINDS = Object.keys(LOOK) as CourseStateKind[];

export type CourseStateLook = 'done' | 'now' | 'quiet' | 'locked' | 'bad';

const DISTINCT_LOOKS: Partial<Record<CourseStateKind, CourseStateLook>> = { passed: 'done', retaken: 'done', exempt: 'done', inProgress: 'now', locked: 'locked' };

const UNREMARKABLE: ReadonlySet<CourseStateKind> = new Set(['notTaken', 'planned']);
export const isUnremarkable = (kind: CourseStateKind): boolean => UNREMARKABLE.has(kind);

export const lookOfState = (kind: CourseStateKind): CourseStateLook => DISTINCT_LOOKS[kind] ?? (LOOK[kind].tone === 'bad' || LOOK[kind].tone === 'failed' ? 'bad' : 'quiet');

export interface CourseState {
  kind: CourseStateKind;
  grade?: number | null | undefined;
  courseCode?: string | null | undefined;
  term?: Term | null | undefined;
  termNumbers?: readonly number[] | undefined;
  credits?: number | null | undefined;
  others?: number | undefined;
}

export interface ShownCourseState {
  tone: CourseStateTone;
  icon: IconName | null;
  text: string;
  grade: string | null;
}

const years = ({ year }: Term): string => `${String(year).slice(2)}–${String(year + 1).slice(2)}`;

type Words = Record<CourseStateKind, (state: CourseState) => string>;

const WORDS: Record<Lang, Words> = {
  vi: {
    notTaken: () => 'Chưa học',
    inProgress: () => 'Đang học',
    passed: () => 'Đã đạt',
    retaken: () => 'Đã đạt',
    exempt: () => 'Miễn',
    failed: () => 'Chưa đạt',
    locked: ({ courseCode }) => (courseCode ? `Cần ${courseCode}` : 'Thiếu môn tiên quyết'),
    notCounted: () => 'Không tính',
    elsewhere: () => 'Nhóm khác',
    planned: () => 'Đã xếp',
    slot: () => 'Chọn môn',
    retake: () => 'Học lại',
    needs: ({ courseCode }) => (courseCode ? `Cần ${courseCode}` : 'Thiếu môn tiên quyết'),
    notOffered: ({ termNumbers }) => (termNumbers?.length ? `Mở HK${termNumbers.join(', ')}` : 'Không mở'),
    tooEarly: ({ term }) => (term ? `Từ HK${term.number} ${years(term)}` : 'Chưa được học'),
    notAfter: ({ courseCode }) => (courseCode ? `Sau ${courseCode}` : 'Sai thứ tự'),
    creditsShort: ({ credits }) => (credits == null ? 'Thiếu tín chỉ' : `Cần ${credits} tín chỉ`),
    placedTwice: () => 'Xếp 2 lần',
    alreadyPassed: () => 'Đã đạt',
    alreadyTaking: () => 'Đang học rồi',
    noResult: () => 'Chưa có điểm',
    creditsUnknown: () => 'Chưa rõ tín chỉ',
  },
  en: {
    notTaken: () => 'Not taken',
    inProgress: () => 'In progress',
    passed: () => 'Passed',
    retaken: () => 'Passed',
    exempt: () => 'Exempt',
    failed: () => 'Failed',
    locked: ({ courseCode }) => (courseCode ? `Needs ${courseCode}` : 'Prerequisite missing'),
    notCounted: () => 'Not counted',
    elsewhere: () => 'Elsewhere',
    planned: () => 'Planned',
    slot: () => 'Choose one',
    retake: () => 'Retake',
    needs: ({ courseCode }) => (courseCode ? `Needs ${courseCode}` : 'Prerequisite missing'),
    notOffered: ({ termNumbers }) => (termNumbers?.length ? `Term ${termNumbers.join(', ')} only` : 'Not offered'),
    tooEarly: ({ term }) => (term ? `From T${term.number} ${years(term)}` : 'Too early'),
    notAfter: ({ courseCode }) => (courseCode ? `After ${courseCode}` : 'Wrong order'),
    creditsShort: ({ credits }) => (credits == null ? 'Too few credits' : `Needs ${credits} ${credits === 1 ? 'credit' : 'credits'}`),
    placedTwice: () => 'Placed twice',
    alreadyPassed: () => 'Passed',
    alreadyTaking: () => 'Already taking',
    noResult: () => 'No result',
    creditsUnknown: () => 'No credits',
  },
};

function wordsOf(state: CourseState, lang: Lang): string {
  if (!state.others) return WORDS[lang][state.kind](state);
  return `${state.kind === 'needs' && state.courseCode ? state.courseCode : WORDS[lang][state.kind](state)} +${state.others}`;
}

const shownGrade = (grade: number, lang: Lang): string => new Intl.NumberFormat(LANGUAGES[lang].tag, { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(grade);

export function shownState(state: CourseState, lang: Lang): ShownCourseState {
  return { ...LOOK[state.kind], text: wordsOf(state, lang), grade: state.grade == null ? null : shownGrade(state.grade, lang) };
}

export interface PlacementIssue {
  code: string;
  missingCourseCodes?: readonly string[] | undefined;
  offeredTermNumbers?: readonly number[] | undefined;
  requiredTerm?: Term | null | undefined;
  afterCourseCode?: string | null | undefined;
  limit?: number | null | undefined;
}

const KIND_OF_ISSUE: Readonly<Record<string, CourseStateKind>> = {
  prerequisite_not_met: 'needs',
  not_offered: 'notOffered',
  before_earliest_term: 'tooEarly',
  not_directly_after: 'notAfter',
  registration_credits_below_minimum: 'creditsShort',
  placed_twice: 'placedTwice',
  already_passed: 'alreadyPassed',
  already_in_progress: 'alreadyTaking',
  past_term_no_attempt: 'noResult',
  not_in_curriculum: 'notCounted',
  credits_not_recorded: 'creditsUnknown',
};
const MOST_SERIOUS_FIRST = Object.keys(KIND_OF_ISSUE);
const seriousness = (issue: PlacementIssue): number => MOST_SERIOUS_FIRST.indexOf(issue.code);

export function stateOfPlacement(issues: readonly PlacementIssue[], { grade, failedBefore, vacant }: { grade?: number | null; failedBefore?: boolean; vacant?: boolean } = {}): CourseState {
  const shown = issues.filter((issue) => issue.code in KIND_OF_ISSUE).sort((a, b) => seriousness(a) - seriousness(b));
  const first = shown[0];
  if (!first) return vacant ? { kind: 'slot' } : failedBefore ? { kind: 'retake', grade } : { kind: 'planned' };
  const kind = KIND_OF_ISSUE[first.code]!;
  return {
    kind,
    ...(kind === 'alreadyPassed' && { grade }),
    courseCode: first.afterCourseCode ?? first.missingCourseCodes?.[0],
    term: first.requiredTerm,
    termNumbers: first.offeredTermNumbers,
    credits: first.limit,
    others: shown.length - 1,
  };
}
