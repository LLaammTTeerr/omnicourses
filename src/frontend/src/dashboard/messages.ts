import type { Lang } from '../locale.js';
import type { TermKind } from '../audit/api.js';
import type { Term } from '../terms.js';

const years = (term: Term) => `${term.year}–${String(term.year + 1).slice(2)}`;
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

interface DashboardMessages {
  viewTerm: string;
  backToNow: string;
  previousTerm: string;
  nextTerm: string;
  chooseTerm: string;
  now: string;
  current: string;
  progress: string;
  donutLabel: (passed: number, total: number | null, parts: string) => string;
  donutPart: (name: string, passed: number, required: number | null) => string;
  together: string;
  course: string;
  code: string;
  creditsColumn: string;
  gradeColumn: string;
  addToPlan: string;
  creditsLeft: (n: number) => string;
  problems: (n: number) => string;
  openInAudit: string;
  fixPlan: (plan: string) => string;
  completePlan: (plan: string) => string;
  registrationIsOpen: string;
  checkLanguage: string;
  chooseElectives: string;
  noCoursesThisTerm: string;
  planThisTerm: string;
  nothingPlanned: string;
  outside: string;
  ofCredits: (total: number | null) => string;
  passed: string;
  inProgress: string;
  left: string;
  credits: (n: number) => string;
  creditUnit: (n: number) => string;
  cumulativeGpa: string;
  targetGraduation: string;
  targetTerm: (term: Term, kind: TermKind | null) => string;
  termGpa: string;
  inProgressCredits: (n: number) => string;
  comparedWith: (term: string) => string;
  groupsTitle: string;
  noGroupTotals: string;
  seeGroups: string;
  barLabel: (d: number, c: number, left: number | null, required: number) => string;
  failed: string;
  termSection: (term: Term, kind: TermKind | null) => string;
  notInPlan: string;
  elective: string;
  retake: string;
  slot: string;
  attention: string;
  noLanguageCertificate: string;
  yearNumber: (year: number) => string;
  byTerm: string;
  graduation: string;
  planned: string;
  gpaOf: (average: string) => string;
  cellTitle: (code: string, name: string, credits: number) => string;
}

export const DASHBOARD_MESSAGES: Record<Lang, DashboardMessages> = {
  vi: {
    viewTerm: 'Xem học kỳ',
    backToNow: 'Về học kỳ hiện tại',
    previousTerm: 'Học kỳ trước',
    nextTerm: 'Học kỳ sau',
    chooseTerm: 'Chọn học kỳ',
    now: ' · nay',
    current: 'Hiện tại',
    progress: 'Tiến độ chương trình',
    donutLabel: (passed, total, parts) => `${passed} trên ${total ?? '—'} tín chỉ đã tích lũy. ${parts}`,
    donutPart: (name, passed, required) => (required === null ? `${name} ${passed}` : `${name} ${passed} trên ${required}`),
    together: 'Cộng chung',
    course: 'Môn học',
    code: 'Mã',
    creditsColumn: 'Tín chỉ',
    gradeColumn: 'Điểm',
    addToPlan: 'Xếp vào lộ trình',
    creditsLeft: (n) => `còn ${n}`,
    problems: (n) => `${n} lỗi`,
    openInAudit: 'Mở trong Xét tốt nghiệp',
    fixPlan: (plan) => `Sửa lỗi trong “${plan}”`,
    completePlan: (plan) => `Xếp thêm môn cho “${plan}”`,
    registrationIsOpen: 'Đang mở đăng ký học phần',
    checkLanguage: 'Kiểm tra chứng chỉ ngoại ngữ',
    chooseElectives: 'Chọn môn tự chọn',
    noCoursesThisTerm: 'Chưa có môn nào',
    planThisTerm: 'Xếp môn cho kỳ này',
    nothingPlanned: 'Chưa có môn',
    outside: 'Ngoài chương trình',
    ofCredits: (total) => `/ ${total ?? '—'} tín chỉ`,
    passed: 'Đã đạt',
    inProgress: 'Đang học',
    left: 'Còn lại',
    credits: (n) => `${n} tín chỉ`,
    creditUnit: () => 'tín chỉ',
    cumulativeGpa: 'GPA tích lũy',
    targetGraduation: 'Mục tiêu tốt nghiệp',
    targetTerm: (term, kind) => `${kind === 'summer' ? 'Hè' : `HK${term.number}`} ${years(term)}`,
    termGpa: 'ĐTB học kỳ',
    inProgressCredits: (n) => `${n} tín chỉ đang học`,
    comparedWith: (term) => `So với cuối ${term}`,
    groupsTitle: 'Nhóm yêu cầu',
    noGroupTotals: 'Chưa ghi nhận số tín chỉ từng nhóm.',
    seeGroups: 'Xem các nhóm',
    barLabel: (d, c, left, required) => `Đã đạt ${d}, đang học ${c}, còn lại ${left ?? '—'} trên ${required} tín chỉ`,
    failed: 'Chưa đạt',
    termSection: (term, kind) => (kind === 'summer' ? `Học kỳ hè, ${years(term)}` : `Học kỳ ${term.number}, ${years(term)}`),
    notInPlan: 'Chưa có trong lộ trình',
    elective: 'Tự chọn',
    retake: 'Học lại',
    slot: 'Môn tự chọn, chưa chọn',
    attention: 'Cần chú ý',
    noLanguageCertificate: 'Chưa có chứng chỉ ngoại ngữ',
    yearNumber: (year) => `Năm thứ ${year}`,
    byTerm: 'Theo học kỳ',
    graduation: 'Tốt nghiệp',
    planned: 'Dự kiến',
    gpaOf: (average) => `ĐTB ${average}`,
    cellTitle: (code, name, credits) => `${code} · ${name} · ${credits} tín chỉ`,
  },
  en: {
    viewTerm: 'View a term',
    backToNow: 'Back to the current term',
    previousTerm: 'Previous term',
    nextTerm: 'Next term',
    chooseTerm: 'Choose a term',
    now: ' · now',
    current: 'Current',
    progress: 'Program progress',
    donutLabel: (passed, total, parts) => `${passed} of ${total ?? '—'} credits earned. ${parts}`,
    donutPart: (name, passed, required) => (required === null ? `${name} ${passed}` : `${name} ${passed} of ${required}`),
    together: 'Together',
    course: 'Course',
    code: 'Code',
    creditsColumn: 'Credits',
    gradeColumn: 'Grade',
    addToPlan: 'Add to plan',
    creditsLeft: (n) => `${n} left`,
    problems: (n) => plural(n, 'problem'),
    openInAudit: 'Open in degree audit',
    fixPlan: (plan) => `Fix “${plan}”`,
    completePlan: (plan) => `Add courses to “${plan}”`,
    registrationIsOpen: 'Course registration is open',
    checkLanguage: 'Check your language certificate',
    chooseElectives: 'Choose your electives',
    noCoursesThisTerm: 'No courses yet',
    planThisTerm: 'Plan this term',
    nothingPlanned: 'No courses',
    outside: 'Outside the curriculum',
    ofCredits: (total) => `/ ${total ?? '—'} credits`,
    passed: 'Passed',
    inProgress: 'In progress',
    left: 'Remaining',
    credits: (n) => plural(n, 'credit'),
    creditUnit: (n) => (n === 1 ? 'credit' : 'credits'),
    cumulativeGpa: 'Cumulative GPA',
    targetGraduation: 'Target graduation',
    targetTerm: (term, kind) => `${kind === 'summer' ? 'Summer' : `T${term.number}`} ${years(term)}`,
    termGpa: 'Term GPA',
    inProgressCredits: (n) => `${plural(n, 'credit')} in progress`,
    comparedWith: (term) => `Compared with the end of ${term}`,
    groupsTitle: 'Requirement groups',
    noGroupTotals: 'No credit totals recorded for the groups.',
    seeGroups: 'See the groups',
    barLabel: (d, c, left, required) => `Passed ${d}, in progress ${c}, remaining ${left ?? '—'} of ${required} credits`,
    failed: 'Failed',
    termSection: (term, kind) => (kind === 'summer' ? `Summer term, ${years(term)}` : `Term ${term.number}, ${years(term)}`),
    notInPlan: 'Not in your plan',
    elective: 'Elective',
    retake: 'Retake',
    slot: 'Elective, not chosen',
    attention: 'Needs attention',
    noLanguageCertificate: 'No language certificate yet',
    yearNumber: (year) => `Year ${year}`,
    byTerm: 'By term',
    graduation: 'Graduation',
    planned: 'Planned',
    gpaOf: (average) => `GPA ${average}`,
    cellTitle: (code, name, credits) => `${code} · ${name} · ${plural(credits, 'credit')}`,
  },
};
