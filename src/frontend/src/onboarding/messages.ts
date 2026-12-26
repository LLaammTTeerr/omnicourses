import type { Lang } from '../locale.js';
import type { CreditsProblem, Step } from './answers.js';

interface OnboardingMessages {
  title: string;
  later: string;
  steps: string;
  step: (n: number, of: number, name: string) => string;
  stepNames: Record<Step, string>;
  questions: Record<Step, string>;
  programNote: (offeredPrograms: string) => string;
  noProgramOffered: string;
  otherPrograms: (n: number) => string;
  programNotListed: string;
  notListedNote: string;
  cohortNotListed: string;
  cohortNotListedNote: string;
  guides: string;
  settings: string;
  signOut: string;
  cohortOption: (year: number) => string;
  cohortSub: (program: string, year: number) => string;
  cohortNote: string;
  graduationNote: string;
  back: string;
  next: string;
  finish: string;
  saving: string;
  pickProgram: string;
  pickCohort: string;
  loadFailed: string;
  retry: string;
  loading: string;
  saveFailed: string;
  rejected: string;
  finished: string;
}

interface GoalMessages {
  graduation: string;
  graduationHint: string;
  notSure: string;
  credits: string;
  creditsHint: string;
  creditsUnit: string;
  creditsProblems: Record<CreditsProblem, string>;
  internship: string;
  internshipHint: string;
  notAnswered: string;
  noInternship: string;
}

export const ONBOARDING_MESSAGES: Record<Lang, OnboardingMessages> = {
  vi: {
    title: 'Bắt đầu',
    later: 'Làm sau',
    steps: 'Các bước',
    step: (n, of, name) => `Câu ${n} / ${of} · ${name}`,
    stepNames: { program: 'Chương trình', cohort: 'Khóa', graduation: 'Mục tiêu', load: 'Tải học' },
    questions: { program: 'Bạn đang học chương trình nào?', cohort: 'Bạn vào trường năm nào?', graduation: 'Bạn muốn tốt nghiệp vào học kỳ nào?', load: 'Mỗi học kỳ bạn muốn học bao nhiêu tín chỉ?' },
    programNote: (offered) => `Mỗi chương trình có CTĐT và quy định tín chỉ riêng. Bản này chỉ có ${offered}; chương trình khác sẽ có khi dữ liệu được kiểm tra xong.`,
    noProgramOffered: 'Bản này chưa mở chương trình nào; mỗi chương trình sẽ có khi dữ liệu được kiểm tra xong. Bạn có thể làm phần này sau.',
    otherPrograms: (n) => `${n} chương trình khác chưa hỗ trợ trong bản này`,
    programNotListed: 'Chương trình của tôi không có trong danh sách',
    notListedNote: 'Bản này chỉ hỗ trợ các chương trình có trong danh sách.',
    cohortNotListed: 'Khóa của tôi không có trong danh sách',
    cohortNotListedNote: 'Bản này chỉ hỗ trợ các khóa có trong danh sách.',
    guides: 'Hướng dẫn',
    settings: 'Cài đặt',
    signOut: 'Đăng xuất',
    cohortOption: (year) => `Khóa ${year}`,
    cohortSub: (program, year) => `CTĐT ${program} của khóa nhập học ${year}`,
    cohortNote: 'Mỗi khóa theo CTĐT của khóa đó. Khóa sau đổi CTĐT không làm lộ trình của bạn sai.',
    graduationNote: 'Đây là mục tiêu của bạn. Học kỳ tốt nghiệp dự kiến sẽ do rule engine tính từ lộ trình.',
    back: 'Quay lại',
    next: 'Tiếp',
    finish: 'Xong',
    saving: 'Đang lưu…',
    pickProgram: 'Hãy chọn một chương trình.',
    pickCohort: 'Hãy chọn khóa của bạn.',
    loadFailed: 'Chưa tải được câu trả lời của bạn.',
    retry: 'Thử lại',
    loading: 'Đang tải…',
    saveFailed: 'Chưa lưu được. Câu trả lời vẫn còn ở đây; thử lại sau ít phút.',
    rejected: 'Máy chủ chưa nhận câu trả lời này:',
    finished: 'Đã lưu. Bạn có thể đổi các câu trả lời này trong Cài đặt.',
  },
  en: {
    title: 'Get started',
    later: 'Later',
    steps: 'Steps',
    step: (n, of, name) => `Question ${n} of ${of} · ${name}`,
    stepNames: { program: 'Program', cohort: 'Cohort', graduation: 'Goal', load: 'Load' },
    questions: { program: 'Which program are you in?', cohort: 'Which year did you start?', graduation: 'When do you want to graduate?', load: 'How many credits do you want to take each term?' },
    programNote: (offered) => `Each program has its own curriculum and credit rules. This release has ${offered} only; others come once their data is checked.`,
    noProgramOffered: 'No program is open in this release yet; each comes once its data is checked. You can finish this step later.',
    otherPrograms: (n) => `${n} other ${n === 1 ? 'program is' : 'programs are'} not in this release yet`,
    programNotListed: 'My program isn’t listed',
    notListedNote: 'Only the listed programs are supported in this release.',
    cohortNotListed: 'My cohort isn’t listed',
    cohortNotListedNote: 'Only the listed cohorts are supported in this release.',
    guides: 'Guides',
    settings: 'Settings',
    signOut: 'Sign out',
    cohortOption: (year) => `Cohort ${year}`,
    cohortSub: (program, year) => `The ${program} curriculum of the ${year} intake`,
    cohortNote: 'Each cohort follows its own curriculum. A later change to the curriculum does not make your plan wrong.',
    graduationNote: 'This is your goal. The rule engine will work out the expected graduation term from your plan.',
    back: 'Back',
    next: 'Next',
    finish: 'Finish',
    saving: 'Saving…',
    pickProgram: 'Choose a program.',
    pickCohort: 'Choose your cohort.',
    loadFailed: 'Your answers could not be loaded.',
    retry: 'Try again',
    loading: 'Loading…',
    saveFailed: 'Nothing was saved. Your answers are still here; try again in a few minutes.',
    rejected: 'The server did not accept this answer:',
    finished: 'Saved. You can change these answers in Settings.',
  },
};

export const GOAL_MESSAGES: Record<Lang, GoalMessages> = {
  vi: {
    graduation: 'Học kỳ muốn tốt nghiệp',
    graduationHint: 'Từ học kỳ này đến 8 năm học sau.',
    notSure: 'Chưa biết',
    credits: 'Số tín chỉ mỗi học kỳ',
    creditsHint: 'Một số nguyên từ 1 trở lên, để trống nếu chưa biết. Giới hạn tín chỉ của chương trình được kiểm tra khi lập lộ trình, không phải ở đây.',
    creditsUnit: 'TC / học kỳ',
    creditsProblems: { whole: 'Nhập một số nguyên từ 1 trở lên.', tooLarge: 'Số này quá lớn.' },
    internship: 'Học kỳ đi thực tập',
    internshipHint: 'Lộ trình xếp môn thực tập vào học kỳ này, có thể kèm môn khác.',
    notAnswered: 'Chưa chọn',
    noInternship: 'Không thực tập',
  },
  en: {
    graduation: 'Graduation goal',
    graduationHint: 'From this term to eight academic years ahead.',
    notSure: 'Not sure yet',
    credits: 'Credits per term',
    creditsHint: 'A whole number of 1 or more, or empty if you are not sure. Your program’s credit limits are checked when a plan is built, not here.',
    creditsUnit: 'credits / term',
    creditsProblems: { whole: 'Enter a whole number of 1 or more.', tooLarge: 'This number is too large.' },
    internship: 'Internship term',
    internshipHint: 'Your plan puts the internship course in this term, possibly with other courses.',
    notAnswered: 'Not chosen',
    noInternship: 'No internship',
  },
};

interface StudyMessages {
  title: string;
  note: string;
  program: string;
  cohort: string;
  cohortOption: (year: number) => string;
  notOffered: (choice: string) => string;
  save: string;
  saving: string;
  saved: string;
  saveFailed: string;
  loading: string;
  loadFailed: string;
  retry: string;
  unfinished: string;
  unfinishedNote: string;
  continue: string;
}

export const STUDY_MESSAGES: Record<Lang, StudyMessages> = {
  vi: {
    title: 'Chương trình và mục tiêu',
    note: 'Đổi chương trình hoặc khóa thì phần xét tốt nghiệp theo lựa chọn mới. Lộ trình đã lập vẫn giữ phiên bản CTĐT lúc lập.',
    program: 'Chương trình',
    cohort: 'Khóa',
    cohortOption: (year) => `Khóa ${year}`,
    notOffered: (choice) => `${choice} (không còn mở)`,
    save: 'Lưu thay đổi',
    saving: 'Đang lưu…',
    saved: 'Đã lưu chương trình và mục tiêu.',
    saveFailed: 'Chưa lưu được. Thử lại sau ít phút.',
    loading: 'Đang tải…',
    loadFailed: 'Chưa tải được chương trình và mục tiêu của bạn.',
    retry: 'Thử lại',
    unfinished: 'Bạn chưa xong phần bắt đầu.',
    unfinishedNote: 'Chọn chương trình, khóa và mục tiêu để dùng các trang khác.',
    continue: 'Làm tiếp',
  },
  en: {
    title: 'Program and goal',
    note: 'A new program or cohort changes what the degree audit checks. Plans already made keep the curriculum version they were made with.',
    program: 'Program',
    cohort: 'Cohort',
    cohortOption: (year) => `Cohort ${year}`,
    notOffered: (choice) => `${choice} (no longer offered)`,
    save: 'Save changes',
    saving: 'Saving…',
    saved: 'Your program and goal are saved.',
    saveFailed: 'Nothing was saved. Try again in a few minutes.',
    loading: 'Loading…',
    loadFailed: 'Your program and goal could not be loaded.',
    retry: 'Try again',
    unfinished: 'You have not finished getting started.',
    unfinishedNote: 'Choose your program, cohort and goal to use the other pages.',
    continue: 'Continue',
  },
};
