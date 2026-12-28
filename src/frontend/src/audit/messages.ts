import type { RequirementGroupKind } from '../curriculum/api.js';
import type { Lang } from '../locale.js';
import type { AuditWarning, AuditWarningCode, CapRule, Classification, CourseStatus, GraduationConditionKind, TermKind } from './api.js';

const credits = (n: number) => `${n} credit${n === 1 ? '' : 's'}`;

interface AuditMessages {
  dashboardTitle: string;
  auditTitle: string;
  gradesTitle: string;
  gradesTrend: string;
  gradesNoAverage: string;
  gradesCourses: string;
  gradesAllTerms: string;
  gradesSearch: string;
  gradesNoResults: string;
  gradesAttempts: (n: number) => string;
  gradesHasFailure: string;
  whatIf: string;
  whatIfNow: string;
  whatIfProjected: string;
  whatIfAverageOf: (term: string) => string;
  whatIfAccumulated: string;
  whatIfBadGrade: string;
  whatIfFailed: string;
  auditLead: string;
  curriculum: (code: string, year: 1 | 2 | 3 | 4) => string;
  loading: string;
  loadFailed: string;
  retry: string;
  onboardingRequired: string;
  onboardingRequiredText: string;
  finishOnboarding: string;
  curriculumNotFound: string;
  curriculumNotFoundText: string;
  openSettings: string;
  noTranscriptTitle: string;
  noTranscriptText: string;
  enterTranscript: string;
  graduation: string;
  graduationDone: string;
  graduationNotYet: string;
  met: string;
  notMet: string;
  notCheckedTitle: string;
  notCheckedText: string;
  metTitle: string;
  unmetTitle: string;
  creditsTitle: string;
  creditsOf: (passed: number, total: number | null) => string;
  inProgress: (n: number) => string;
  remaining: (n: number) => string;
  accumulated: (n: number) => string;
  creditsExcluded: (n: number) => string;
  creditsShort: (n: number) => string;
  gpaTitle: string;
  average: string;
  accumulatedAverage: string;
  fourPoint: string;
  classification: string;
  classifications: Record<Classification, string>;
  noGrade: string;
  groupsTitle: string;
  kinds: Record<RequirementGroupKind, string>;
  groupCredits: (passed: number, required: number) => string;
  noMinimum: string;
  noMinimumIn: (names: string) => string;
  overflowIn: (n: number) => string;
  overflowOut: (n: number, target: string | null) => string;
  missing: string;
  missingCredits: (n: number) => string;
  awaiting: (n: number) => string;
  nothingMissing: string;
  byCombined: string;
  seeCombined: (names: string) => string;
  combinedTitle: string;
  combinedCredits: (credits: number, min: number) => string;
  combinedOf: (names: string) => string;
  courseTable: (group: string) => string;
  code: string;
  course: string;
  credits: string;
  status: string;
  grade: string;
  statuses: Record<CourseStatus, string>;
  countedIn: (group: string) => string;
  outsideTotal: string;
  outsideGpa: string;
  results: { exempt: string; pass: string; fail: string };
  termsTitle: string;
  term: string;
  termKinds: Record<TermKind, string>;
  load: string;
  exemptNotCounted: string;
  passed: string;
  passedHint: string;
  termAverage: string;
  cumulative: string;
  caps: (min: number | null, max: number) => string;
  capRules: Record<CapRule, (credits: number, limit: number) => string>;
  capRoutes: Record<CapRule, string>;
  noViolation: string;
  unmatchedTitle: string;
  unmatchedText: string;
  warningsTitle: string;
  warnings: Record<AuditWarningCode, (warning: AuditWarning) => string>;
  totalCondition: (n: number | null) => string;
  combinedCondition: (name: string, min: number) => string;
  conditions: Record<Exclude<GraduationConditionKind, 'requirement_group' | 'combined_minimum' | 'total_credits'>, string>;
  citation: string;
  openTranscript: string;
  openPlanner: string;
  engineNote: string;
}

const PETITION_ROUTE_VI = 'Được phép nếu có đơn được khoa đồng ý và Hiệu trưởng phê duyệt (QĐ 1175/QĐ-KHTN Điều 7.2.b).';
const BELOW_MINIMUM_ROUTE_VI = 'Đăng ký dưới mức tối thiểu cần có văn bản chấp thuận của trường, qua đơn được khoa đồng ý và Hiệu trưởng phê duyệt (QĐ 1175/QĐ-KHTN Điều 7.2.b).';
const BELOW_MINIMUM_ROUTE_EN = 'Registering below the minimum needs written approval from the school, through a petition that the faculty supports and the Rector approves (QĐ 1175/QĐ-KHTN Điều 7.2.b).';
const PETITION_ROUTE_EN = 'Allowed by a petition that the faculty supports and the Rector approves (QĐ 1175/QĐ-KHTN Điều 7.2.b).';

export const AUDIT_MESSAGES: Record<Lang, AuditMessages> = {
  vi: {
    dashboardTitle: 'Tổng quan',
    auditTitle: 'Xét tốt nghiệp',
    gradesTitle: 'Điểm số',
    gradesTrend: 'Điểm trung bình theo học kỳ (thang 10)',
    gradesNoAverage: 'Chưa có điểm trung bình',
    gradesCourses: 'Kết quả học phần',
    gradesAllTerms: 'Tất cả học kỳ',
    gradesSearch: 'Tìm theo mã hoặc tên học phần',
    gradesNoResults: 'Không có học phần phù hợp với bộ lọc.',
    gradesAttempts: (n) => `${n} lượt học`,
    gradesHasFailure: 'Có lượt chưa đạt',
    whatIf: 'Thử điểm',
    whatIfNow: 'Hiện tại',
    whatIfProjected: 'Dự kiến',
    whatIfAverageOf: (term) => `ĐTB ${term}`,
    whatIfAccumulated: 'ĐTB tích lũy',
    whatIfBadGrade: 'Điểm từ 0 đến 10, tối đa một chữ số thập phân.',
    whatIfFailed: 'Chưa tính được điểm dự kiến.',
    auditLead: 'Từng nhóm yêu cầu, các học phần đã được tính, số tín chỉ và phần còn thiếu, theo bảng điểm bạn đã lưu.',
    curriculum: (code, year) => `${code} · sinh viên năm ${year}`,
    loading: 'Đang xét bảng điểm…',
    loadFailed: 'Chưa tải được kết quả xét tốt nghiệp.',
    retry: 'Thử lại',
    onboardingRequired: 'Bạn chưa chọn chương trình và khóa.',
    onboardingRequiredText: 'Cần biết chương trình và khóa của bạn thì mới xét được tiến độ tốt nghiệp.',
    finishOnboarding: 'Hoàn tất khai báo',
    curriculumNotFound: 'Chưa có chương trình đào tạo cho chương trình và khóa bạn chọn.',
    curriculumNotFoundText: 'Đổi chương trình hoặc khóa trong Cài đặt, hoặc chờ chương trình đào tạo được nhập.',
    openSettings: 'Mở Cài đặt',
    noTranscriptTitle: 'Chưa có bảng điểm.',
    noTranscriptText: 'Kết quả dưới đây coi như bạn chưa đạt học phần nào. Nhập bảng điểm để xét đúng tiến độ của bạn.',
    enterTranscript: 'Nhập bảng điểm',
    graduation: 'Điều kiện tốt nghiệp',
    graduationDone: 'Đạt mọi điều kiện kiểm tra được',
    graduationNotYet: 'Chưa đủ điều kiện tốt nghiệp',
    met: 'Đã đạt',
    notMet: 'Chưa đạt',
    notCheckedTitle: 'Trường sẽ xét',
    notCheckedText: 'Dữ liệu của OmniCourse không cho biết các điều kiện này, nên chúng không bao giờ được coi là đã đạt.',
    metTitle: 'Đã đạt',
    unmetTitle: 'Chưa đạt',
    creditsTitle: 'Tín chỉ',
    creditsOf: (passed, total) => (total === null ? `${passed} TC` : `${passed} / ${total} TC`),
    inProgress: (n) => `${n} TC đang học`,
    remaining: (n) => `còn ${n} TC`,
    accumulated: (n) => `${n} TC tích lũy`,
    creditsExcluded: (n) => `Trong đó ${n} TC không tính vào tổng tín chỉ tốt nghiệp.`,
    creditsShort: (n) => `${n} TC`,
    gpaTitle: 'Điểm trung bình',
    average: 'ĐTB (Điều 15.1.a)',
    accumulatedAverage: 'ĐTB tích lũy (Điều 15.1.b)',
    fourPoint: 'Thang 4 (tham khảo)',
    classification: 'Xếp loại',
    classifications: { excellent: 'Xuất sắc', very_good: 'Giỏi', good: 'Khá', fairly_good: 'Trung bình khá', average: 'Trung bình', weak: 'Yếu', poor: 'Kém' },
    noGrade: 'Chưa có',
    groupsTitle: 'Nhóm yêu cầu',
    kinds: { compulsory: 'Bắt buộc', elective: 'Tự chọn' },
    groupCredits: (passed, required) => `${passed} / ${required} TC`,
    noMinimum: 'Không có tối thiểu riêng',
    noMinimumIn: (names) => `Không có tối thiểu riêng · tính trong ${names}`,
    overflowIn: (n) => `+${n} TC dư từ nhóm khác`,
    overflowOut: (n, target) => (target ? `${n} TC dư tính cho ${target}` : `${n} TC dư tính cho nhóm khác`),
    missing: 'Còn thiếu',
    missingCredits: (n) => `${n} TC`,
    awaiting: (n) => `chờ kết quả ${n} TC đang học`,
    nothingMissing: 'Không còn thiếu gì.',
    byCombined: 'Xét theo tối thiểu chung',
    seeCombined: (names) => `xem ${names}`,
    combinedTitle: 'Tối thiểu chung của nhiều nhóm',
    combinedCredits: (credits, min) => `${credits} / ${min} TC`,
    combinedOf: (names) => `Gồm: ${names}`,
    courseTable: (group) => `Học phần của nhóm ${group}`,
    code: 'Mã',
    course: 'Học phần',
    credits: 'TC',
    status: 'Trạng thái',
    grade: 'Điểm',
    statuses: { passed: 'Đã đạt', in_progress: 'Đang học', failed: 'Chưa đạt', not_taken: 'Chưa học', counted_in_other_group: 'Tính ở nhóm khác' },
    countedIn: (group) => `Tính ở nhóm ${group}`,
    outsideTotal: 'Ngoài tổng TC',
    outsideGpa: 'Không tính ĐTB',
    results: { exempt: 'Miễn', pass: 'Đạt', fail: 'Không đạt' },
    termsTitle: 'Theo học kỳ',
    term: 'Học kỳ',
    termKinds: { main: 'Học kỳ chính', summer: 'Học kỳ hè' },
    load: 'Khối lượng',
    exemptNotCounted: 'Không tính các học phần được miễn (Điều 7.1.b).',
    passed: 'Đạt',
    passedHint: 'Tín chỉ đạt trong học kỳ, chỉ tính học phần thuộc chương trình đào tạo.',
    termAverage: 'ĐTB học kỳ',
    cumulative: 'ĐTB tích lũy đến kỳ',
    caps: (min, max) => (min === null ? `tối đa ${max} TC` : `${min}–${max} TC`),
    capRules: {
      below_minimum: (credits, limit) => `${credits} TC, dưới mức tối thiểu ${limit} TC`,
      above_maximum: (credits, limit) => `${credits} TC, vượt mức tối đa ${limit} TC`,
    },
    capRoutes: {
      below_minimum: BELOW_MINIMUM_ROUTE_VI,
      above_maximum: PETITION_ROUTE_VI,
    },
    noViolation: 'Trong giới hạn',
    unmatchedTitle: 'Học phần không được tính',
    unmatchedText: 'Không nhóm nào của chương trình đào tạo có các học phần này, nên chúng không được tính vào tín chỉ hay điểm trung bình.',
    warningsTitle: 'Lưu ý',
    warnings: {
      credits_differ: ({ courseCode, transcriptCredits, curriculumCredits }) =>
        transcriptCredits && curriculumCredits !== null
          ? `${courseCode}: bảng điểm ghi ${transcriptCredits.join(', ')} TC, chương trình đào tạo ghi ${curriculumCredits} TC; số nhỏ hơn được tính.`
          : `${courseCode}: số tín chỉ trong bảng điểm khác chương trình đào tạo; số nhỏ hơn được tính.`,
      same_term_attempts: ({ courseCode }) => `${courseCode}: nhiều lần học xong trong cùng một học kỳ; kết quả thấp hơn được tính.`,
      not_in_curriculum: ({ courseCode }) => `${courseCode}: không thuộc nhóm nào và chưa có học phần tương đương, nên không được tính.`,
    },
    totalCondition: (n) => (n === null ? 'Tổng tín chỉ của khóa chưa được ghi nhận' : `Tích lũy tối thiểu ${n} TC của khóa`),
    combinedCondition: (name, min) => `${name}: tối thiểu ${min} TC`,
    conditions: {
      no_prosecution_or_suspension: 'Không bị truy cứu trách nhiệm hình sự hoặc đang bị kỷ luật đình chỉ học tập',
      defence_education_certificate: 'Chứng chỉ Giáo dục quốc phòng - An ninh',
      foreign_language_standard: 'Chuẩn ngoại ngữ của trường',
      it_standard: 'Chuẩn tin học của chương trình',
      study_time_limit: 'Hoàn thành trong thời gian học tối đa',
    },
    citation: 'Căn cứ',
    openTranscript: 'Bảng điểm',
    openPlanner: 'Lộ trình',
    engineNote: 'Mọi con số do rule engine tính từ bảng điểm bạn đã lưu, theo QĐ 1175/QĐ-KHTN. Không có con số nào do AI quyết định.',
  },
  en: {
    dashboardTitle: 'Dashboard',
    auditTitle: 'Degree audit',
    gradesTitle: 'Grades',
    gradesTrend: 'Term average trend (out of 10)',
    gradesNoAverage: 'No average',
    gradesCourses: 'Course results',
    gradesAllTerms: 'All terms',
    gradesSearch: 'Search by course code or name',
    gradesNoResults: 'No courses match your filters.',
    gradesAttempts: (n) => `${n} attempts`,
    gradesHasFailure: 'Includes a failed attempt',
    whatIf: 'What if',
    whatIfNow: 'Now',
    whatIfProjected: 'Projected',
    whatIfAverageOf: (term) => `${term} average`,
    whatIfAccumulated: 'Accumulated average',
    whatIfBadGrade: 'A grade from 0 to 10, at most one decimal.',
    whatIfFailed: 'The projected averages could not be worked out.',
    auditLead: 'Every requirement group, the courses counted in it, its credits and what is still missing, from the transcript you saved.',
    curriculum: (code, year) => `${code} · year ${year}`,
    loading: 'Checking your transcript…',
    loadFailed: 'The degree audit could not be loaded.',
    retry: 'Try again',
    onboardingRequired: 'You have not chosen your program and cohort yet.',
    onboardingRequiredText: 'Your progress toward graduation needs your program and cohort.',
    finishOnboarding: 'Finish onboarding',
    curriculumNotFound: 'There is no curriculum for the program and cohort you chose.',
    curriculumNotFoundText: 'Change your program or cohort in Settings, or wait until the curriculum is entered.',
    openSettings: 'Open Settings',
    noTranscriptTitle: 'No transcript yet.',
    noTranscriptText: 'The figures below assume you have passed no course. Enter your transcript to see your real progress.',
    enterTranscript: 'Enter your transcript',
    graduation: 'Graduation requirements',
    graduationDone: 'Every condition OmniCourse can check is met',
    graduationNotYet: 'Not ready to graduate yet',
    met: 'Met',
    notMet: 'Not met',
    notCheckedTitle: 'For the school to check',
    notCheckedText: 'OmniCourse has no data on these conditions, so it never treats them as met.',
    metTitle: 'Met',
    unmetTitle: 'Not met',
    creditsTitle: 'Credits',
    creditsOf: (passed, total) => (total === null ? credits(passed) : `${passed} / ${credits(total)}`),
    inProgress: (n) => `${n} in progress`,
    remaining: (n) => `${n} to go`,
    accumulated: (n) => `${credits(n)} accumulated`,
    creditsExcluded: (n) => `Includes ${credits(n)} outside the graduation total.`,
    creditsShort: (n) => `${n} cr`,
    gpaTitle: 'Averages',
    average: 'Average (Điều 15.1.a)',
    accumulatedAverage: 'Accumulated average (Điều 15.1.b)',
    fourPoint: '4-point scale (reference)',
    classification: 'Classification',
    classifications: { excellent: 'Excellent', very_good: 'Very good', good: 'Good', fairly_good: 'Fairly good', average: 'Average', weak: 'Weak', poor: 'Poor' },
    noGrade: 'None yet',
    groupsTitle: 'Requirement groups',
    kinds: { compulsory: 'Compulsory', elective: 'Elective' },
    groupCredits: (passed, required) => `${passed} / ${credits(required)}`,
    noMinimum: 'No minimum of its own',
    noMinimumIn: (names) => `No minimum of its own · counts in ${names}`,
    overflowIn: (n) => `+${n} surplus ${n === 1 ? 'credit' : 'credits'} from another group`,
    overflowOut: (n, target) => `${n} surplus ${n === 1 ? 'credit counts' : 'credits count'} for ${target ?? 'another group'}`,
    missing: 'Still missing',
    missingCredits: credits,
    awaiting: (n) => `waiting on ${credits(n)} in progress`,
    nothingMissing: 'Nothing missing.',
    byCombined: 'Checked by the shared minimum',
    seeCombined: (names) => `see ${names}`,
    combinedTitle: 'Minimums across groups',
    combinedCredits: (passed, min) => `${passed} / ${credits(min)}`,
    combinedOf: (names) => `Adds up: ${names}`,
    courseTable: (group) => `Courses of ${group}`,
    code: 'Code',
    course: 'Course',
    credits: 'Cr',
    status: 'Status',
    grade: 'Grade',
    statuses: { passed: 'Passed', in_progress: 'In progress', failed: 'Not passed', not_taken: 'Not taken', counted_in_other_group: 'Counted elsewhere' },
    countedIn: (group) => `Counted in ${group}`,
    outsideTotal: 'Outside the total',
    outsideGpa: 'Not in the GPA',
    results: { exempt: 'Exempt', pass: 'Pass', fail: 'Fail' },
    termsTitle: 'By term',
    term: 'Term',
    termKinds: { main: 'Main term', summer: 'Summer term' },
    load: 'Load',
    exemptNotCounted: 'Exempt courses are not counted (Điều 7.1.b).',
    passed: 'Passed',
    passedHint: 'Credits passed this term that count toward your curriculum.',
    termAverage: 'Term average',
    cumulative: 'Accumulated to date',
    caps: (min, max) => (min === null ? `at most ${credits(max)}` : `${min}–${max} credits`),
    capRules: {
      below_minimum: (load, limit) => `${credits(load)}, below the minimum of ${limit}`,
      above_maximum: (load, limit) => `${credits(load)}, above the maximum of ${limit}`,
    },
    capRoutes: {
      below_minimum: BELOW_MINIMUM_ROUTE_EN,
      above_maximum: PETITION_ROUTE_EN,
    },
    noViolation: 'Within the caps',
    unmatchedTitle: 'Courses not counted',
    unmatchedText: 'No group of the curriculum lists these courses, so they count toward neither credits nor averages.',
    warningsTitle: 'Notes',
    warnings: {
      credits_differ: ({ courseCode, transcriptCredits, curriculumCredits }) =>
        transcriptCredits && curriculumCredits !== null
          ? `${courseCode}: the transcript gives ${transcriptCredits.length === 1 ? credits(transcriptCredits[0]!) : `${transcriptCredits.join(', ')} credits`} and the curriculum ${curriculumCredits}; the smaller number counts.`
          : `${courseCode}: the transcript and the curriculum give different credits; the smaller number counts.`,
      same_term_attempts: ({ courseCode }) => `${courseCode}: several attempts finished in the same term; the worse result counts.`,
      not_in_curriculum: ({ courseCode }) => `${courseCode}: in no group and with no recorded equivalent, so it does not count.`,
    },
    totalCondition: (n) => (n === null ? 'The cohort total is not recorded' : `At least ${credits(n)} toward the cohort total`),
    combinedCondition: (name, min) => `${name}: at least ${credits(min)}`,
    conditions: {
      no_prosecution_or_suspension: 'Not prosecuted, and not serving a suspension',
      defence_education_certificate: 'The national defence and security education certificate',
      foreign_language_standard: "The school's foreign-language standard",
      it_standard: 'The IT standard of the curriculum',
      study_time_limit: 'Finishing within the maximum study time',
    },
    citation: 'Basis',
    openTranscript: 'Transcript',
    openPlanner: 'Roadmap',
    engineNote: 'Every figure is worked out by the rule engine from the transcript you saved, under QĐ 1175/QĐ-KHTN. No figure is decided by AI.',
  },
};
