import type { Lang } from '../locale.js';
import type { CreditsProblem, Step } from './answers.js';

interface OnboardingMessages {
  title: string;
  later: string;
  step: (n: number, of: number) => string;
  headings: Record<Step, string>;
  noProgramOffered: string;
  otherPrograms: (n: number) => string;
  programNotListed: string;
  notListedNote: string;
  guides: string;
  yearNotListed: string;
  yearNotListedNote: string;
  signOut: string;
  back: string;
  next: string;
  finish: string;
  pickProgram: string;
  pickCohort: string;
  loadFailed: string;
  saveFailed: string;
  rejected: string;
  finished: string;
}

interface GoalMessages {
  graduation: string;
  notSure: string;
  credits: string;
  creditsUnit: string;
  creditsProblems: Record<CreditsProblem, string>;
  internship: string;
  internshipHint: string;
  noInternship: string;
}

export const ONBOARDING_MESSAGES: Record<Lang, OnboardingMessages> = {
  vi: {
    title: 'Bắt đầu',
    later: 'Để sau',
    step: (n, of) => `Bước ${n} / ${of}`,
    headings: { program: 'Chương trình học', cohort: 'Năm nhập học', graduation: 'Tốt nghiệp và thực tập', load: 'Số tín chỉ mỗi học kỳ' },
    noProgramOffered: 'Chưa có chương trình nào để chọn.',
    otherPrograms: (n) => `${n} chương trình chưa hỗ trợ`,
    programNotListed: 'Chương trình khác',
    notListedNote: 'OmniCourse chưa có chương trình của bạn.',
    guides: 'Xem hướng dẫn',
    yearNotListed: 'Năm khác',
    yearNotListedNote: 'OmniCourse chưa hỗ trợ khóa của bạn.',
    signOut: 'Đăng xuất',
    back: 'Quay lại',
    next: 'Tiếp tục',
    finish: 'Hoàn tất',
    pickProgram: 'Chọn chương trình của bạn.',
    pickCohort: 'Chọn năm nhập học.',
    loadFailed: 'Không tải được câu trả lời của bạn.',
    saveFailed: 'Chưa lưu được. Thử lại sau ít phút.',
    rejected: 'Câu trả lời này chưa được lưu:',
    finished: 'Đã lưu. Có thể đổi lại trong Cài đặt.',
  },
  en: {
    title: 'Get started',
    later: 'Finish later',
    step: (n, of) => `Step ${n} of ${of}`,
    headings: { program: 'Your program', cohort: 'Year you started', graduation: 'Graduation and internship', load: 'Credits per term' },
    noProgramOffered: 'No program is available yet.',
    otherPrograms: (n) => `${n} ${n === 1 ? 'program' : 'programs'} not available yet`,
    programNotListed: 'Another program',
    notListedNote: 'OmniCourse does not have your program yet.',
    guides: 'Read the guides',
    yearNotListed: 'Another year',
    yearNotListedNote: 'OmniCourse does not have your year yet.',
    signOut: 'Sign out',
    back: 'Back',
    next: 'Next',
    finish: 'Finish',
    pickProgram: 'Choose your program.',
    pickCohort: 'Choose the year you started.',
    loadFailed: 'Your answers could not be loaded.',
    saveFailed: 'Not saved. Try again in a few minutes.',
    rejected: 'This answer was not saved:',
    finished: 'Saved. You can change these answers in Settings.',
  },
};

export const GOAL_MESSAGES: Record<Lang, GoalMessages> = {
  vi: {
    graduation: 'Học kỳ muốn tốt nghiệp',
    notSure: 'Chưa biết',
    credits: 'Số tín chỉ mỗi học kỳ',
    creditsUnit: 'tín chỉ',
    creditsProblems: { whole: 'Nhập số nguyên từ 1 trở lên.', tooLarge: 'Số này quá lớn.' },
    internship: 'Học kỳ thực tập',
    internshipHint: 'Lộ trình xếp môn thực tập vào học kỳ này, có thể kèm môn khác.',
    noInternship: 'Không thực tập',
  },
  en: {
    graduation: 'Graduation goal',
    notSure: 'Not sure yet',
    credits: 'Credits per term',
    creditsUnit: 'credits',
    creditsProblems: { whole: 'Enter a whole number of 1 or more.', tooLarge: 'This number is too large.' },
    internship: 'Internship term',
    internshipHint: 'Your plan puts the internship course in this term, possibly with other courses.',
    noInternship: 'No internship',
  },
};

interface StudyMessages {
  title: string;
  auditChanges: string;
  program: string;
  cohort: string;
  notOffered: (choice: string) => string;
  save: string;
  saved: string;
  saveFailed: string;
  loadFailed: string;
  unfinished: string;
  continue: string;
}

export const STUDY_MESSAGES: Record<Lang, StudyMessages> = {
  vi: {
    title: 'Chương trình và mục tiêu',
    auditChanges: 'Kết quả xét tốt nghiệp sẽ tính lại theo lựa chọn mới.',
    program: 'Chương trình',
    cohort: 'Năm nhập học',
    notOffered: (choice) => `${choice} (không còn mở)`,
    save: 'Lưu thay đổi',
    saved: 'Đã lưu chương trình và mục tiêu.',
    saveFailed: 'Chưa lưu được. Thử lại sau ít phút.',
    loadFailed: 'Không tải được chương trình và mục tiêu của bạn.',
    unfinished: 'Chưa thiết lập xong',
    continue: 'Thiết lập tiếp',
  },
  en: {
    title: 'Program and goal',
    auditChanges: 'Your degree audit will be worked out again.',
    program: 'Program',
    cohort: 'Year you started',
    notOffered: (choice) => `${choice} (no longer offered)`,
    save: 'Save changes',
    saved: 'Your program and goal are saved.',
    saveFailed: 'Not saved. Try again in a few minutes.',
    loadFailed: 'Your program and goal could not be loaded.',
    unfinished: 'Setup is not finished',
    continue: 'Finish setup',
  },
};
