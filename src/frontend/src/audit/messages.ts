import type { Lang } from '../locale.js';
import type { AuditWarning, AuditWarningCode, CapRule, Classification, CourseStatus, GraduationConditionKind, TermKind } from './api.js';

const credits = (n: number) => `${n} credit${n === 1 ? '' : 's'}`;

interface AuditMessages {
  dashboardTitle: string;
  auditTitle: string;
  gradesTitle: string;
  gradesByTerm: string;
  gradesAverage: (score: string) => string;
  outOfTen: string;
  cumulativeGpa: string;
  unmetTitle: string;
  remaining: (n: number) => string;
  waiting: (n: number) => string;
  together: string;
  showAll: (n: number) => string;
  showFewer: string;
  coverageTitle: string;
  basisTitle: string;
  countsTotal: string;
  countsGpa: string;
  yes: string;
  no: string;
  attempts: string;
  accumulated: string;
  gradesAllTerms: string;
  gradesSearch: string;
  gradesNoResults: string;
  foundOutsideOnly: string;
  gradesAttempts: (n: number) => string;
  attemptsOf: (code: string) => string;
  whatIf: string;
  whatIfNow: string;
  whatIfProjected: string;
  whatIfAverageOf: (term: string) => string;
  whatIfBadGrade: string;
  whatIfFailed: string;
  curriculum: (code: string, year: 1 | 2 | 3 | 4) => string;
  loadFailed: string;
  onboardingRequired: string;
  finishOnboarding: string;
  curriculumNotFound: string;
  openSettings: string;
  noTranscriptTitle: string;
  enterTranscript: string;
  graduation: string;
  graduationDone: string;
  graduationNotYet: string;
  met: string;
  notCheckedTitle: string;
  creditsTitle: string;
  creditsOf: (passed: number, total: number | null) => string;
  inProgress: (n: number) => string;
  creditsExcluded: (n: number) => string;
  creditsShort: (n: number) => string;
  average: string;
  accumulatedAverage: string;
  fourPoint: string;
  classification: string;
  classifications: Record<Classification, string>;
  groupsTitle: string;
  overflowIn: (n: number) => string;
  overflowOut: (n: number, target: string | null) => string;
  course: string;
  code: string;
  creditUnit: (n: number) => string;
  courses: string;
  credits: string;
  status: string;
  grade: string;
  statuses: Record<CourseStatus, string>;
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
  capBasisTitle: string;
  capPetitionCitation: string;
  notInTotal: (total: number | null) => string;
  gradesNoTranscript: string;
  gradesOutside: string;
  unmatchedTitle: string;
  warningsTitle: string;
  warnings: Record<AuditWarningCode, (warning: AuditWarning) => string>;
  totalCondition: (n: number | null) => string;
  combinedCondition: (name: string, min: number) => string;
  conditions: Record<Exclude<GraduationConditionKind, 'requirement_group' | 'combined_minimum' | 'total_credits'>, string>;
  citation: string;
  openTranscript: string;
}

const CAP_PETITION_CITATION = 'QĐ 1175/QĐ-KHTN Điều 7.2.b';
const PETITION_ROUTE_VI = 'Được phép nếu có đơn được khoa đồng ý và Hiệu trưởng phê duyệt.';
const BELOW_MINIMUM_ROUTE_VI = 'Đăng ký dưới mức tối thiểu cần có văn bản chấp thuận của trường, qua đơn được khoa đồng ý và Hiệu trưởng phê duyệt.';
const BELOW_MINIMUM_ROUTE_EN = 'Registering below the minimum needs written approval from the school, through a petition that the faculty supports and the Rector approves.';
const PETITION_ROUTE_EN = 'Allowed by a petition that the faculty supports and the Rector approves.';

export const AUDIT_MESSAGES: Record<Lang, AuditMessages> = {
  vi: {
    dashboardTitle: 'Tổng quan',
    auditTitle: 'Xét tốt nghiệp',
    gradesTitle: 'Điểm số',
    gradesByTerm: 'Điểm trung bình từng học kỳ',
    gradesAverage: (score) => `ĐTB ${score}`,
    outOfTen: '/10',
    cumulativeGpa: 'GPA tích lũy',
    unmetTitle: 'Còn thiếu',
    remaining: (n) => `Còn ${n} tín chỉ`,
    waiting: (n) => `Chờ kết quả ${n} tín chỉ`,
    together: 'Cộng chung',
    showAll: (n) => `Xem cả ${n} môn`,
    showFewer: 'Thu gọn',
    coverageTitle: 'Kết quả này xét những gì',
    basisTitle: 'Cách tính và căn cứ',
    countsTotal: 'Tính vào tổng tín chỉ',
    countsGpa: 'Tính vào GPA',
    yes: 'Có',
    no: 'Không',
    attempts: 'Các lần học',
    accumulated: 'Tín chỉ tích lũy',
    gradesAllTerms: 'Tất cả học kỳ',
    gradesSearch: 'Tìm môn học',
    gradesNoResults: 'Không tìm thấy môn nào',
    foundOutsideOnly: 'Chỉ có ngoài chương trình, xem bên dưới',
    gradesAttempts: (n) => `${n} lượt học`,
    attemptsOf: (code) => `Các lần học ${code}`,
    whatIf: 'Thử điểm',
    whatIfNow: 'Hiện tại',
    whatIfProjected: 'Dự kiến',
    whatIfAverageOf: (term) => `ĐTB ${term}`,
    whatIfBadGrade: 'Nhập điểm từ 0 đến 10, tối đa một chữ số thập phân.',
    whatIfFailed: 'Không tính được điểm dự kiến.',
    curriculum: (code, year) => `${code} · sinh viên năm ${year}`,
    loadFailed: 'Chưa tải được kết quả xét tốt nghiệp.',
    onboardingRequired: 'Chọn chương trình và khóa của bạn',
    finishOnboarding: 'Chọn chương trình',
    curriculumNotFound: 'Chưa có chương trình đào tạo cho khóa của bạn',
    openSettings: 'Đổi chương trình hoặc khóa',
    noTranscriptTitle: 'Nhập bảng điểm để biết bạn còn thiếu gì',
    enterTranscript: 'Nhập bảng điểm',
    graduation: 'Điều kiện tốt nghiệp',
    graduationDone: 'Đủ điều kiện, trừ phần trường xét',
    graduationNotYet: 'Chưa đủ điều kiện tốt nghiệp',
    met: 'Đã đạt',
    notCheckedTitle: 'Trường sẽ xét',
    creditsTitle: 'Tín chỉ',
    creditsOf: (passed, total) => (total === null ? `${passed} tín chỉ` : `${passed} / ${total} tín chỉ`),
    inProgress: (n) => `${n} tín chỉ đang học`,
    creditsShort: (n) => `${n} tín chỉ`,
    creditsExcluded: (n) => `${n} tín chỉ ngoài tổng tốt nghiệp`,
    average: 'ĐTB học tập (Điều 15.1.a)',
    accumulatedAverage: 'GPA tích lũy (Điều 15.1.b)',
    fourPoint: 'GPA tích lũy thang 4, tham khảo',
    classification: 'Xếp loại',
    classifications: { excellent: 'Xuất sắc', very_good: 'Giỏi', good: 'Khá', fairly_good: 'Trung bình khá', average: 'Trung bình', weak: 'Yếu', poor: 'Kém' },
    groupsTitle: 'Nhóm yêu cầu',
    overflowIn: (n) => `+${n} tín chỉ dư từ nhóm khác`,
    overflowOut: (n, target) => (target ? `${n} tín chỉ dư tính cho ${target}` : `${n} tín chỉ dư tính cho nhóm khác`),
    course: 'Môn học',
    code: 'Mã',
    creditUnit: () => 'tín chỉ',
    courses: 'Các môn học',
    credits: 'Tín chỉ',
    status: 'Kết quả',
    grade: 'Điểm',
    statuses: { passed: 'Đã đạt', in_progress: 'Đang học', failed: 'Chưa đạt', not_taken: 'Chưa học', counted_in_other_group: 'Tính ở nhóm khác' },
    results: { exempt: 'Miễn', pass: 'Đạt', fail: 'Chưa đạt' },
    termsTitle: 'Theo học kỳ',
    term: 'Học kỳ',
    termKinds: { main: 'Học kỳ chính', summer: 'Học kỳ hè' },
    load: 'Tín chỉ đăng ký',
    exemptNotCounted: 'Không tính môn được miễn',
    passed: 'Tín chỉ đạt',
    passedHint: 'Chỉ tính môn trong chương trình',
    termAverage: 'ĐTB học kỳ',
    cumulative: 'GPA tích lũy',
    caps: (min, max) => (min === null ? `tối đa ${max} tín chỉ` : `${min}–${max} tín chỉ`),
    capRules: {
      below_minimum: (credits, limit) => `${credits} tín chỉ, dưới mức tối thiểu ${limit} tín chỉ`,
      above_maximum: (credits, limit) => `${credits} tín chỉ, vượt mức tối đa ${limit} tín chỉ`,
    },
    capRoutes: {
      below_minimum: BELOW_MINIMUM_ROUTE_VI,
      above_maximum: PETITION_ROUTE_VI,
    },
    capBasisTitle: 'Đăng ký ngoài giới hạn tín chỉ học kỳ',
    capPetitionCitation: CAP_PETITION_CITATION,
    notInTotal: (total) => (total === null ? 'Không tính vào tổng' : `Không tính vào ${total} tín chỉ`),
    gradesNoTranscript: 'Nhập bảng điểm để xem điểm của bạn',
    gradesOutside: 'Không tính: ngoài chương trình',
    unmatchedTitle: 'Ngoài chương trình, không được tính',
    warningsTitle: 'Cần xem lại',
    warnings: {
      credits_differ: ({ courseCode, transcriptCredits, curriculumCredits }) =>
        transcriptCredits && curriculumCredits !== null
          ? `${courseCode}: bảng điểm ghi ${transcriptCredits.join(', ')} tín chỉ, chương trình ghi ${curriculumCredits} tín chỉ. Tính số nhỏ hơn.`
          : `${courseCode}: số tín chỉ trong bảng điểm khác chương trình. Tính số nhỏ hơn.`,
      same_term_attempts: ({ courseCode }) => `${courseCode}: học nhiều lần trong một học kỳ. Tính kết quả thấp hơn.`,
      not_in_curriculum: ({ courseCode }) => `${courseCode}: không có trong chương trình nên không được tính.`,
    },
    totalCondition: (n) => (n === null ? 'Chưa rõ tổng tín chỉ của khóa' : `Đủ ${n} tín chỉ của chương trình`),
    combinedCondition: (name, min) => `${name}: cộng chung ít nhất ${min} tín chỉ`,
    conditions: {
      no_prosecution_or_suspension: 'Không bị truy cứu trách nhiệm hình sự hoặc đang bị kỷ luật đình chỉ học tập',
      defence_education_certificate: 'Chứng chỉ Giáo dục quốc phòng - An ninh',
      foreign_language_standard: 'Chuẩn ngoại ngữ của trường',
      it_standard: 'Chuẩn tin học của chương trình',
      study_time_limit: 'Hoàn thành trong thời gian học tối đa',
    },
    citation: 'Căn cứ',
    openTranscript: 'Bảng điểm',
  },
  en: {
    dashboardTitle: 'Dashboard',
    auditTitle: 'Degree audit',
    gradesTitle: 'Grades',
    gradesByTerm: 'Average by term',
    gradesAverage: (score) => `Average ${score}`,
    outOfTen: '/10',
    cumulativeGpa: 'Cumulative GPA',
    unmetTitle: 'Still needed',
    remaining: (n) => `${credits(n)} left`,
    waiting: (n) => `Waiting on ${credits(n)}`,
    together: 'Together',
    showAll: (n) => (n === 1 ? 'Show 1 course' : `Show all ${n} courses`),
    showFewer: 'Show less',
    coverageTitle: 'What this result covers',
    basisTitle: 'How this is worked out',
    countsTotal: 'Counts toward credits',
    countsGpa: 'Counts toward GPA',
    yes: 'Yes',
    no: 'No',
    attempts: 'Attempts',
    accumulated: 'Credits earned',
    gradesAllTerms: 'All terms',
    gradesSearch: 'Find a course',
    gradesNoResults: 'No course matches.',
    foundOutsideOnly: 'Only outside your curriculum, see below.',
    gradesAttempts: (n) => `${n} attempts`,
    attemptsOf: (code) => `Attempts at ${code}`,
    whatIf: 'Try grades',
    whatIfNow: 'Now',
    whatIfProjected: 'Projected',
    whatIfAverageOf: (term) => `${term} average`,
    whatIfBadGrade: 'Enter a grade from 0 to 10, with at most one decimal.',
    whatIfFailed: 'Could not work out the projected averages.',
    curriculum: (code, year) => `${code} · year ${year}`,
    loadFailed: 'Could not load your degree audit.',
    onboardingRequired: 'Choose your program and cohort',
    finishOnboarding: 'Choose program',
    curriculumNotFound: 'We do not have the curriculum for your cohort yet',
    openSettings: 'Change program or cohort',
    noTranscriptTitle: 'Add your transcript to see what you have left',
    enterTranscript: 'Add transcript',
    graduation: 'Graduation requirements',
    graduationDone: 'All done, except what the school checks',
    graduationNotYet: 'Not ready to graduate yet',
    met: 'Met',
    notCheckedTitle: 'For the school to check',
    creditsTitle: 'Credits',
    creditsOf: (passed, total) => (total === null ? credits(passed) : `${passed} / ${credits(total)}`),
    inProgress: (n) => `${n} in progress`,
    creditsShort: credits,
    creditsExcluded: (n) => `${credits(n)} outside the graduation total`,
    average: 'Study average (Điều 15.1.a)',
    accumulatedAverage: 'Cumulative GPA (Điều 15.1.b)',
    fourPoint: 'Cumulative GPA out of 4, for reference',
    classification: 'Classification',
    classifications: { excellent: 'Excellent', very_good: 'Very good', good: 'Good', fairly_good: 'Fairly good', average: 'Average', weak: 'Weak', poor: 'Poor' },
    groupsTitle: 'Requirement groups',
    overflowIn: (n) => `+${n} surplus ${n === 1 ? 'credit' : 'credits'} from another group`,
    overflowOut: (n, target) => `${n} surplus ${n === 1 ? 'credit counts' : 'credits count'} for ${target ?? 'another group'}`,
    course: 'Course',
    code: 'Code',
    creditUnit: (n) => (n === 1 ? 'credit' : 'credits'),
    courses: 'Courses',
    credits: 'Credits',
    status: 'Result',
    grade: 'Grade',
    statuses: { passed: 'Passed', in_progress: 'In progress', failed: 'Failed', not_taken: 'Not taken', counted_in_other_group: 'Counted elsewhere' },
    results: { exempt: 'Exempt', pass: 'Passed', fail: 'Failed' },
    termsTitle: 'By term',
    term: 'Term',
    termKinds: { main: 'Main term', summer: 'Summer term' },
    load: 'Credits taken',
    exemptNotCounted: 'Exempt courses not counted',
    passed: 'Credits passed',
    passedHint: 'Curriculum courses only',
    termAverage: 'Term average',
    cumulative: 'Cumulative GPA',
    caps: (min, max) => (min === null ? `at most ${credits(max)}` : `${min}–${max} credits`),
    capRules: {
      below_minimum: (load, limit) => `${credits(load)}, below the minimum of ${limit}`,
      above_maximum: (load, limit) => `${credits(load)}, above the maximum of ${limit}`,
    },
    capRoutes: {
      below_minimum: BELOW_MINIMUM_ROUTE_EN,
      above_maximum: PETITION_ROUTE_EN,
    },
    capBasisTitle: 'Registering outside the term credit caps',
    capPetitionCitation: CAP_PETITION_CITATION,
    notInTotal: (total) => (total === null ? 'Not in the total' : `Not in the ${total}`),
    gradesNoTranscript: 'Add your transcript to see your grades',
    gradesOutside: 'Not counted: outside your curriculum',
    unmatchedTitle: 'Outside your curriculum, not counted',
    warningsTitle: 'Worth checking',
    warnings: {
      credits_differ: ({ courseCode, transcriptCredits, curriculumCredits }) =>
        transcriptCredits && curriculumCredits !== null
          ? `${courseCode}: the transcript gives ${transcriptCredits.length === 1 ? credits(transcriptCredits[0]!) : `${transcriptCredits.join(', ')} credits`} and the curriculum ${curriculumCredits}. The smaller number counts.`
          : `${courseCode}: the transcript and the curriculum give different credits. The smaller number counts.`,
      same_term_attempts: ({ courseCode }) => `${courseCode}: taken more than once in one term. The lower result counts.`,
      not_in_curriculum: ({ courseCode }) => `${courseCode}: not in your curriculum, so it does not count.`,
    },
    totalCondition: (n) => (n === null ? 'Total credits not known for your cohort' : `All ${credits(n)} of the curriculum`),
    combinedCondition: (name, min) => `${name}: at least ${credits(min)} together`,
    conditions: {
      no_prosecution_or_suspension: 'Not prosecuted, and not serving a suspension',
      defence_education_certificate: 'The national defence and security education certificate',
      foreign_language_standard: "The school's foreign-language standard",
      it_standard: 'The IT standard of the curriculum',
      study_time_limit: 'Finishing within the maximum study time',
    },
    citation: 'Basis',
    openTranscript: 'Transcript',
  },
};
