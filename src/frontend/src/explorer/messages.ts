import type { CourseReadiness, RequirementGroupKind, TranscriptCourseStatus } from '../curriculum/api.js';
import type { Lang } from '../locale.js';
import type { StatusFilter } from './filters.js';

interface ExplorerMessages {
  title: string;
  summary: (credits: number | null) => string;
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
  graphUpstream: (codes: string) => string;
  graphDownstream: (codes: string) => string;
  graphDetails: string;
  search: string;
  searchPlaceholder: string;
  filter: string;
  status: string;
  anyStatus: string;
  statusFilters: Record<StatusFilter, string>;
  kind: string;
  anyKind: string;
  courses: (n: number) => string;
  passedUnit: string;
  passedOf: (passed: number, courses: number) => string;
  countInSchoolText: (courses: number) => string;
  kinds: Record<RequirementGroupKind, string>;
  creditRule: (kind: RequirementGroupKind, total: number | null, min: number | null) => string | null;
  credits: (n: number) => string;
  standings: Record<TranscriptCourseStatus | CourseReadiness, string>;
  needsFirst: string;
  prerequisites: string;
  noPrerequisite: string;
  notRecorded: string;
  conditions: string;
  earliestTerm: (term: string) => string;
  creditMinimum: (credits: number, from: string) => string;
  directlyAfter: (code: string) => string;
  unlocks: string;
  offeredIn: string;
  terms: (terms: number[]) => string;
  termLabel: (term: number) => string;
  periods: string;
  periodKinds: { theory: string; lab: string; exercise: string; project: string };
  memberships: string;
  membershipsFailed: string;
  openPlans: string;
  noMatch: string;
  clearFilters: string;
  loadFailed: string;
  programsFailed: string;
  noCurriculum: string;
}

const viTerm = (term: number) => `Học kỳ ${term}`;
const enTerm = (term: number) => `Term ${term}`;

export const EXPLORER_MESSAGES: Record<Lang, ExplorerMessages> = {
  vi: {
    title: 'Chương trình đào tạo',
    summary: (credits) => (credits === null ? '' : `${credits} tín chỉ để tốt nghiệp`),
    program: 'Chương trình',
    cohort: 'Khóa',
    cohortOption: (year) => `Khóa ${year}`,
    view: 'Cách xem',
    listTab: 'Danh sách',
    graphTab: 'Sơ đồ tiên quyết',
    graphHint: 'Mũi tên đi từ môn cần học trước đến môn học được sau đó.',
    graphScrollHint: 'Cuộn để xem thêm.',
    graphCoverage: (unknown, total) => `${unknown} trên ${total} môn chưa có dữ liệu tiên quyết.`,
    graphNoRecords: 'Chưa có dữ liệu tiên quyết cho chương trình này.',
    graphNoPrerequisites: 'Chương trình này không có môn tiên quyết.',
    graphExternal: 'Ngoài chương trình này',
    graphUpstream: (codes) => `Cần đạt trước: ${codes}`,
    graphDownstream: (codes) => `Học được sau đó: ${codes}`,
    graphDetails: 'Xem môn',
    search: 'Tìm môn',
    searchPlaceholder: 'Mã hoặc tên môn',
    filter: 'Lọc theo nhóm',
    status: 'Trạng thái',
    anyStatus: 'Mọi trạng thái',
    statusFilters: { notPassed: 'Chưa hoàn thành', available: 'Đủ tiên quyết', inProgress: 'Đang học', failed: 'Chưa đạt', passed: 'Đã đạt' },
    kind: 'Loại nhóm',
    anyKind: 'Mọi loại',
    courses: (n) => `${n} môn`,
    passedUnit: 'đã đạt',
    passedOf: (passed, courses) => `${passed} trên ${courses} môn đã đạt`,
    countInSchoolText: (courses) => `${courses} học phần`,
    kinds: { compulsory: 'Bắt buộc', elective: 'Tự chọn' },
    creditRule: (kind, total, min) => {
      if (kind === 'compulsory') return total === null ? null : `${total} tín chỉ`;
      return min === null ? null : `tối thiểu ${min} tín chỉ`;
    },
    credits: (n) => `${n} tín chỉ`,
    standings: { passed: 'Đã đạt', in_progress: 'Đang học', failed: 'Chưa đạt', available: 'Đủ tiên quyết', locked: 'Chưa đủ tiên quyết' },
    needsFirst: 'Cần đạt trước:',
    prerequisites: 'Tiên quyết',
    noPrerequisite: 'Không có',
    notRecorded: 'Chưa có dữ liệu',
    conditions: 'Điều kiện khác',
    earliestTerm: (term) => `Học sớm nhất vào ${term}.`,
    creditMinimum: (credits, from) => `Đăng ký từ ${from}: cần ít nhất ${credits} tín chỉ tính vào tổng tín chỉ tốt nghiệp.`,
    directlyAfter: (code) => `Học ngay sau học kỳ học ${code}.`,
    unlocks: 'Học được sau đó',
    offeredIn: 'Mở vào',
    terms: (terms) => terms.map(viTerm).join(', '),
    termLabel: viTerm,
    periods: 'Số tiết',
    periodKinds: { theory: 'Lý thuyết', lab: 'Thực hành', exercise: 'Bài tập', project: 'Đồ án' },
    memberships: 'Thuộc nhóm',
    membershipsFailed: 'Không tải được nhóm của môn này.',
    openPlans: 'Mở lộ trình',
    noMatch: 'Không có môn nào khớp.',
    clearFilters: 'Xóa bộ lọc',
    loadFailed: 'Không tải được chương trình đào tạo.',
    programsFailed: 'Không tải được danh sách chương trình.',
    noCurriculum: 'Chưa có chương trình đào tạo cho khóa này.',
  },
  en: {
    title: 'Curriculum',
    summary: (credits) => (credits === null ? '' : `${credits} credits to graduate`),
    program: 'Program',
    cohort: 'Cohort',
    cohortOption: (year) => `Cohort ${year}`,
    view: 'View',
    listTab: 'List',
    graphTab: 'Prerequisite graph',
    graphHint: 'Arrows go from a course to the ones you can take after it.',
    graphScrollHint: 'Scroll to see more.',
    graphCoverage: (unknown, total) => `Prerequisite data is missing for ${unknown} of ${total} courses.`,
    graphNoRecords: 'No prerequisites are recorded for this curriculum yet.',
    graphNoPrerequisites: 'This curriculum has no prerequisites.',
    graphExternal: 'Outside this curriculum',
    graphUpstream: (codes) => `Pass first: ${codes}`,
    graphDownstream: (codes) => `Opens up: ${codes}`,
    graphDetails: 'View course',
    search: 'Search courses',
    searchPlaceholder: 'Course code or name',
    filter: 'Filter by group',
    status: 'Status',
    anyStatus: 'Any status',
    statusFilters: { notPassed: 'Not passed yet', available: 'Prerequisites met', inProgress: 'In progress', failed: 'Failed', passed: 'Passed' },
    kind: 'Type',
    anyKind: 'Any type',
    courses: (n) => (n === 1 ? '1 course' : `${n} courses`),
    passedUnit: 'passed',
    passedOf: (passed, courses) => `${passed} of ${courses} courses passed`,
    countInSchoolText: (courses) => (courses === 1 ? '1 course' : `${courses} courses`),
    kinds: { compulsory: 'Compulsory', elective: 'Elective' },
    creditRule: (kind, total, min) => {
      if (kind === 'compulsory') return total === null ? null : `${total} credits`;
      return min === null ? null : `at least ${min} credits`;
    },
    credits: (n) => (n === 1 ? '1 credit' : `${n} credits`),
    standings: { passed: 'Passed', in_progress: 'In progress', failed: 'Failed', available: 'Prerequisites met', locked: 'Prerequisites not met' },
    needsFirst: 'Needs first:',
    prerequisites: 'Prerequisites',
    noPrerequisite: 'No prerequisite',
    notRecorded: 'Not recorded yet',
    conditions: 'Other conditions',
    earliestTerm: (term) => `Take it no earlier than ${term}.`,
    creditMinimum: (credits, from) => `To register from ${from}: at least ${credits} credits that count toward graduation.`,
    directlyAfter: (code) => `Take it in the term right after ${code}.`,
    unlocks: 'Opens up',
    offeredIn: 'Offered in',
    terms: (terms) => terms.map(enTerm).join(', '),
    termLabel: enTerm,
    periods: 'Class hours',
    periodKinds: { theory: 'Lecture', lab: 'Lab', exercise: 'Exercise', project: 'Project' },
    memberships: 'Group',
    membershipsFailed: 'Could not load the group of this course.',
    openPlans: 'Open plans',
    noMatch: 'No course matches.',
    clearFilters: 'Clear filters',
    loadFailed: 'Could not load the curriculum.',
    programsFailed: 'Could not load the programs.',
    noCurriculum: 'There is no curriculum for this cohort yet.',
  },
};
