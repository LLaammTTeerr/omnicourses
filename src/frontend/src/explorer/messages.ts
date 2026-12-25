import type { CourseReadiness, RequirementGroupKind, TranscriptCourseStatus } from '../curriculum/api.js';
import type { Lang } from '../locale.js';

interface ExplorerMessages {
  title: string;
  summary: (courses: number, credits: number | null) => string;
  program: string;
  cohort: string;
  cohortOption: (year: number) => string;
  view: string;
  listTab: string;
  graphTab: string;
  graphHint: string;
  graphScrollHint: string;
  graphCoverage: (unknown: number, total: number) => string;
  graphNoRecords: string;
  graphNoPrerequisites: string;
  graphExternal: string;
  graphChain: (code: string) => string;
  graphUpstream: (codes: string) => string;
  graphDownstream: (codes: string) => string;
  graphDetails: string;
  search: string;
  searchPlaceholder: string;
  filter: string;
  all: string;
  courses: (n: number) => string;
  rule: (kind: RequirementGroupKind, total: number | null, min: number | null) => string;
  kinds: Record<RequirementGroupKind, string>;
  credits: (n: number) => string;
  inTranscript: string;
  transcriptStatuses: Record<TranscriptCourseStatus, string>;
  transcriptNotes: Record<TranscriptCourseStatus, string>;
  readiness: string;
  readinessStatuses: Record<CourseReadiness, string>;
  missingPrerequisites: (codes: string[]) => string;
  conditions: string;
  earliestTerm: (term: string) => string;
  creditMinimum: (credits: number, from: string) => string;
  directlyAfter: (code: string) => string;
  unlocks: string;
  openPlanner: string;
  noMatch: string;
  noMatchHint: string;
  loading: string;
  loadFailed: string;
  programsFailed: string;
  noCurriculum: string;
  retry: string;
  close: string;
  code: string;
  creditsLabel: string;
  periods: string;
  periodKinds: { theory: string; lab: string; exercise: string; project: string };
  memberships: string;
  membershipsFailed: string;
  noPrerequisites: string;
  prerequisitesNone: string;
  prerequisitesListed: (codes: string[]) => string;
  termsUnknown: string;
  termsListed: (terms: number[]) => string;
  source: string;
}

export const EXPLORER_MESSAGES: Record<Lang, ExplorerMessages> = {
  vi: {
    title: 'Chương trình đào tạo',
    summary: (courses, credits) => `${courses} học phần` + (credits === null ? '' : ` · ${credits} TC để tốt nghiệp`),
    program: 'Chương trình',
    cohort: 'Khóa',
    cohortOption: (year) => `Khóa ${year}`,
    view: 'Cách xem chương trình đào tạo',
    listTab: 'Danh sách',
    graphTab: 'Sơ đồ tiên quyết',
    graphHint: 'Mũi tên đi từ môn tiên quyết đến môn yêu cầu. Chọn một môn để xem chuỗi tiên quyết.',
    graphScrollHint: 'Cuộn để xem thêm.',
    graphCoverage: (unknown, total) => `Chưa ghi nhận dữ liệu tiên quyết cho ${unknown}/${total} học phần.`,
    graphNoRecords: 'Chưa ghi nhận liên kết tiên quyết trong chương trình này.',
    graphNoPrerequisites: 'Chương trình này không có môn tiên quyết.',
    graphExternal: 'Ngoài chương trình này',
    graphChain: (code) => `Chuỗi tiên quyết của ${code}`,
    graphUpstream: (codes) => `Cần đạt trước: ${codes}`,
    graphDownstream: (codes) => `Các môn phụ thuộc: ${codes}`,
    graphDetails: 'Xem chi tiết học phần',
    search: 'Tìm học phần',
    searchPlaceholder: 'Mã hoặc tên môn, ví dụ hoc may',
    filter: 'Lọc theo nhóm',
    all: 'Tất cả',
    courses: (n) => `${n} học phần`,
    rule: (kind, total, min) =>
      kind === 'compulsory' ? (total === null ? 'Bắt buộc' : `Bắt buộc · ${total} TC`) : min === null ? 'Tự chọn' : `Tự chọn · tối thiểu ${min} TC`,
    kinds: { compulsory: 'bắt buộc', elective: 'tự chọn' },
    credits: (n) => `${n} TC`,
    inTranscript: 'Bảng điểm',
    transcriptStatuses: { passed: 'Đã đạt', in_progress: 'Đang học', failed: 'Chưa đạt' },
    transcriptNotes: {
      passed: 'Lần hoàn thành gần nhất trong bảng điểm bạn đã lưu đạt học phần này.',
      in_progress: 'Học phần này đang học trong bảng điểm bạn đã lưu.',
      failed: 'Lần hoàn thành gần nhất trong bảng điểm bạn đã lưu chưa đạt học phần này.',
    },
    readiness: 'Điều kiện học',
    readinessStatuses: { available: 'Đủ tiên quyết', locked: 'Chưa đủ tiên quyết' },
    missingPrerequisites: (codes) => `Cần đạt trước: ${codes.join(', ')}.`,
    conditions: 'Điều kiện khác',
    earliestTerm: (term) => `Học sớm nhất vào ${term}.`,
    creditMinimum: (credits, from) => `Đăng ký từ ${from}: cần ít nhất ${credits} tín chỉ tính vào tổng tín chỉ tốt nghiệp.`,
    directlyAfter: (code) => `Học ngay sau học kỳ học ${code}.`,
    unlocks: 'Mở khóa',
    openPlanner: 'Mở lộ trình học tập',
    noMatch: 'Không có học phần nào khớp.',
    noMatchHint: 'Thử mã môn hoặc bỏ lọc nhóm.',
    loading: 'Đang tải chương trình…',
    loadFailed: 'Chưa tải được chương trình đào tạo.',
    programsFailed: 'Chưa tải được danh sách chương trình.',
    noCurriculum: 'Chưa có chương trình đào tạo cho khóa này.',
    retry: 'Thử lại',
    close: 'Đóng',
    code: 'Mã học phần',
    creditsLabel: 'Tín chỉ',
    periods: 'Số tiết',
    periodKinds: { theory: 'LT', lab: 'TH', exercise: 'BT', project: 'ĐT' },
    memberships: 'Thuộc nhóm',
    membershipsFailed: 'Chưa tải được các nhóm của môn này.',
    noPrerequisites: 'Chưa ghi nhận môn tiên quyết.',
    prerequisitesNone: 'Không có môn tiên quyết.',
    prerequisitesListed: (codes) => `Môn tiên quyết: ${codes.join(', ')}.`,
    termsUnknown: 'Chưa ghi nhận học kỳ mở môn.',
    termsListed: (terms) => `Học kỳ mở môn: ${terms.map((n) => `HK${n}`).join(', ')}.`,
    source: 'Dữ liệu CTĐT nhập theo văn bản gốc của trường, không do AI trích xuất.',
  },
  en: {
    title: 'Curriculum',
    summary: (courses, credits) => `${courses} courses` + (credits === null ? '' : ` · ${credits} credits to graduate`),
    program: 'Program',
    cohort: 'Cohort',
    cohortOption: (year) => `Cohort ${year}`,
    view: 'Curriculum view',
    listTab: 'List',
    graphTab: 'Prerequisite graph',
    graphHint: 'Arrows point from a prerequisite to the course that requires it. Select a course to see its chain.',
    graphScrollHint: 'Scroll to see more.',
    graphCoverage: (unknown, total) => `Prerequisite data is missing for ${unknown} of ${total} courses.`,
    graphNoRecords: 'No prerequisite links have been recorded for this curriculum.',
    graphNoPrerequisites: 'This curriculum has no prerequisites.',
    graphExternal: 'Outside this curriculum',
    graphChain: (code) => `Dependency chain for ${code}`,
    graphUpstream: (codes) => `Prerequisites in this chain: ${codes}`,
    graphDownstream: (codes) => `Dependent courses: ${codes}`,
    graphDetails: 'View course details',
    search: 'Search courses',
    searchPlaceholder: 'A code or a name, e.g. hoc may',
    filter: 'Filter by group',
    all: 'All',
    courses: (n) => `${n} courses`,
    rule: (kind, total, min) =>
      kind === 'compulsory' ? (total === null ? 'Compulsory' : `Compulsory · ${total} credits`) : min === null ? 'Elective' : `Elective · at least ${min} credits`,
    kinds: { compulsory: 'compulsory', elective: 'elective' },
    credits: (n) => `${n} cr`,
    inTranscript: 'Transcript',
    transcriptStatuses: { passed: 'Passed', in_progress: 'In progress', failed: 'Failed' },
    transcriptNotes: {
      passed: 'Your latest completed attempt in the saved transcript passed this course.',
      in_progress: 'This course is currently in progress in your saved transcript.',
      failed: 'Your latest completed attempt in the saved transcript failed this course.',
    },
    readiness: 'Readiness',
    readinessStatuses: { available: 'Prerequisites met', locked: 'Prerequisites not met' },
    missingPrerequisites: (codes) => `Needs first: ${codes.join(', ')}.`,
    conditions: 'Other conditions',
    earliestTerm: (term) => `Take it no earlier than ${term}.`,
    creditMinimum: (credits, from) => `To register from ${from}: at least ${credits} credits that count toward graduation.`,
    directlyAfter: (code) => `Take it in the term right after ${code}.`,
    unlocks: 'Unlocks',
    openPlanner: 'Open planner',
    noMatch: 'No course matches.',
    noMatchHint: 'Try a course code, or clear the group filter.',
    loading: 'Loading the curriculum…',
    loadFailed: 'The curriculum could not be loaded.',
    programsFailed: 'The programs could not be loaded.',
    noCurriculum: 'There is no curriculum for this cohort yet.',
    retry: 'Try again',
    close: 'Close',
    code: 'Course code',
    creditsLabel: 'Credits',
    periods: 'Periods',
    periodKinds: { theory: 'Lecture', lab: 'Lab', exercise: 'Exercise', project: 'Project' },
    memberships: 'In groups',
    membershipsFailed: 'The groups of this course could not be loaded.',
    noPrerequisites: 'Prerequisites are not recorded yet.',
    prerequisitesNone: 'No prerequisite.',
    prerequisitesListed: (codes) => `Prerequisites: ${codes.join(', ')}.`,
    termsUnknown: 'Offering terms are not recorded yet.',
    termsListed: (terms) => `Offering terms: ${terms.map((n) => `term ${n}`).join(', ')}.`,
    source: 'Curriculum data is entered from the school’s official documents, not extracted by AI.',
  },
};
