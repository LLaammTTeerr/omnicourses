import { extraColour, segments, type Colour, type Row, type RowState, type Segment } from '../dashboard/dashboard.js';
import type { Lang } from '../locale.js';
import type { PlanIssue } from '../plans/api.js';
import type { WordedIssue } from '../plans/messages.js';
import type { Term } from '../terms.js';

export type LandingGroup = 'core' | 'math' | 'elective' | 'phys' | 'gen' | 'elec' | 'thesis';

interface GroupSpec {
  id: LandingGroup;
  colour: Row['colour'];
  required: number;
  name: Record<Lang, string>;
}

export const LANDING_GROUPS: readonly GroupSpec[] = [
  { id: 'core', colour: 'core', required: 40, name: { vi: 'Khoa học máy tính (A): bắt buộc', en: 'Computer Science (A): compulsory' } },
  { id: 'math', colour: 'math', required: 16, name: { vi: 'Toán học', en: 'Mathematics' } },
  { id: 'phys', colour: 'phys', required: 12, name: { vi: 'Vật lý', en: 'Physics' } },
  { id: 'gen', colour: 'gen', required: 26, name: { vi: 'Ngoài Khoa học máy tính', en: 'Non-Computer Science' } },
  { id: 'elec', colour: 'elec', required: 16, name: { vi: 'Khoa học máy tính (A): tự chọn', en: 'Computer Science (A): elective' } },
  { id: 'elective', colour: 'extra-1', required: 43, name: { vi: 'Tự chọn (B) + (C)', en: 'Electives (B) + (C)' } },
  { id: 'thesis', colour: 'thesis', required: 10, name: { vi: 'Tốt nghiệp', en: 'Graduation' } },
];

export interface LandingCourse {
  code: string;
  credits: number;
  group: LandingGroup;
  term: number;
  name: Record<Lang, string>;
}

const course = (term: number, group: LandingGroup, code: string, credits: number, vi: string, en: string): LandingCourse => ({ term, group, code, credits, name: { vi, en } });

export const NOW = 3;
export const RULE_TERM = 10;
export const RULE_COURSE = 'CS470';
export const RULE_NEEDS = 'CS469';

export const COURSES: readonly LandingCourse[] = [
  course(0, 'core', 'CS160', 4, 'Nhập môn Tin học', 'Introduction to Computer Science'),
  course(0, 'math', 'MTH251', 4, 'Vi tích phân I', 'Calculus I'),
  course(0, 'gen', 'CM102', 4, 'Tư duy phản biện', 'Critical Thinking'),
  course(0, 'gen', 'BAA00004', 3, 'Pháp luật đại cương', 'General Law'),
  course(1, 'core', 'CS163', 4, 'Cấu trúc dữ liệu', 'Data Structures'),
  course(1, 'math', 'MTH252', 4, 'Vi tích phân II', 'Calculus II'),
  course(1, 'phys', 'PH211', 4, 'Vật lý đại cương I', 'General Physics I'),
  course(1, 'gen', 'WR227', 4, 'Kỹ năng viết tài liệu khoa học', 'Technical Writing'),
  course(1, 'gen', 'BAA00101', 3, 'Triết học Mác - Lênin', 'Marxist-Leninist Philosophy'),
  course(2, 'core', 'CS201', 4, 'Lập trình hệ thống', 'Computer Systems Programming'),
  course(2, 'core', 'CS250', 4, 'Cấu trúc rời rạc I', 'Discrete Structures I'),
  course(2, 'math', 'MTH261', 4, 'Đại số tuyến tính', 'Introduction to Linear Algebra'),
  course(2, 'elec', 'CS251', 4, 'Cấu trúc logic', 'Logical Structures'),
  course(3, 'core', 'CS202', 4, 'Các hệ thống lập trình', 'Programming Systems'),
  course(3, 'core', 'CS300', 4, 'Nhập môn Công nghệ phần mềm', 'Elements of Software Engineering'),
  course(3, 'math', 'STAT451', 4, 'Xác suất thống kê cho CNTT I', 'Applied Statistics for Engineers and Scientists I'),
  course(3, 'phys', 'PH212', 4, 'Vật lý đại cương II', 'General Physics II'),
  course(3, 'gen', 'BAA00102', 2, 'Kinh tế chính trị Mác - Lênin', 'Marxist-Leninist Political Economics'),
  course(4, 'core', 'CS333', 4, 'Nhập môn Hệ điều hành', 'Introduction to Operating Systems'),
  course(4, 'core', 'CS486', 4, 'Nhập môn các hệ cơ sở dữ liệu', 'Introduction to Database Systems'),
  course(4, 'phys', 'PH213', 4, 'Vật lý đại cương III', 'General Physics III'),
  course(4, 'gen', 'BAA00103', 2, 'Chủ nghĩa xã hội khoa học', 'Scientific Socialism'),
  course(5, 'core', 'ECE341', 4, 'Phần cứng máy tính', 'Computer Hardware'),
  course(5, 'elec', 'CS320', 4, 'Nguyên lý các ngôn ngữ lập trình', 'Principles of Programming Languages'),
  course(5, 'elective', 'MTH253', 4, 'Vi tích phân III', 'Calculus III'),
  course(5, 'gen', 'BAA00104', 2, 'Lịch sử Đảng Cộng sản Việt Nam', 'History of Vietnamese Communist Party'),
  course(6, 'elec', 'CS350', 4, 'Thuật toán và độ phức tạp', 'Algorithms and Complexity'),
  course(6, 'elec', 'CS311', 4, 'Cấu trúc tính toán', 'Computational Structures'),
  course(6, 'elective', 'STAT452', 4, 'Xác suất thống kê cho CNTT II', 'Applied Statistics for Engineers and Scientists II'),
  course(6, 'gen', 'BAA00003', 2, 'Tư tưởng Hồ Chí Minh', 'Ho Chi Minh\'s Ideology'),
  course(7, 'core', 'CS323', 4, 'Đạo đức khoa học', 'Social, Ethical, and Legal Issues'),
  course(7, 'gen', 'SC203', 4, 'Phương pháp khoa học', 'Scientific Method'),
  course(7, 'elective', 'CS414', 4, 'Máy học', 'Machine Learning'),
  course(8, 'elective', 'CS424', 4, 'Phát triển ứng dụng web', 'Web Application Development'),
  course(8, 'elective', 'CS412', 4, 'Thị giác máy tính', 'Computer Vision'),
  course(8, 'elective', 'CS426', 4, 'Phát triển ứng dụng trên thiết bị di động', 'Mobile Application Development'),
  course(9, 'elective', 'CS418', 4, 'Nhập môn xử lý ngôn ngữ tự nhiên', 'Introduction to Natural Language Processing'),
  course(9, 'elective', 'CS434', 4, 'An ninh máy tính', 'Computer Security'),
  course(9, 'elective', 'CS411', 4, 'Đồ họa máy tính', 'Computer Graphics'),
  course(10, 'thesis', RULE_NEEDS, 5, 'Đồ án tốt nghiệp thực tế I', 'Capstone Project I'),
  course(10, 'elective', 'CS430', 4, 'Tương tác người - máy', 'Human - Computer Interaction'),
  course(11, 'thesis', RULE_COURSE, 5, 'Đồ án tốt nghiệp thực tế II', 'Capstone Project II'),
  course(11, 'elective', 'CS423', 4, 'Kiểm chứng phần mềm', 'Software Testing'),
];

const FIRST_YEAR = 2025;
const TERMS_IN_A_YEAR = 3;

export const TERMS: readonly Term[] = Array.from({ length: 12 }, (_, i) => ({
  year: FIRST_YEAR + Math.floor(i / TERMS_IN_A_YEAR),
  number: ((i % TERMS_IN_A_YEAR) + 1) as Term['number'],
}));

export const TOTAL = LANDING_GROUPS.reduce((sum, group) => sum + group.required, 0);

export const groupSpec = (id: LandingGroup): GroupSpec => LANDING_GROUPS.find((group) => group.id === id)!;

export function groupHue(colour: Colour): Record<string, string> | undefined {
  const extra = extraColour(colour);
  return extra && { ...extra, '--on': '#fff' };
}

export const RULE_ISSUE: WordedIssue & Pick<PlanIssue, 'kind' | 'citation'> = {
  code: 'prerequisite_not_met',
  kind: 'violation',
  citation: 'QĐ 1175/QĐ-KHTN Điều 3.1.c',
  term: TERMS[RULE_TERM]!,
  courseCode: RULE_COURSE,
  missingCourseCodes: [RULE_NEEDS],
  offeredTermNumbers: [],
  credits: null,
  limit: null,
};

export const creditsAt = (term: number): number => Math.min(TOTAL, COURSES.filter((c) => c.term < term).reduce((sum, c) => sum + c.credits, 0));

export const EARNED = creditsAt(NOW);
export const IN_PROGRESS = creditsAt(NOW + 1) - EARNED;

const NO_LINES = { cur: [], fail: [], todo: [], done: [], unplaced: null };

export function progressAt(term: number): RowState[] {
  return LANDING_GROUPS.map((group) => {
    const of = (when: (c: LandingCourse) => boolean) => COURSES.filter((c) => c.group === group.id && when(c)).reduce((sum, c) => sum + c.credits, 0);
    const d = Math.min(group.required, of((c) => c.term < term));
    const c = term > NOW ? 0 : of((x) => x.term === term);
    return {
      row: { key: group.id, hash: '', name: group.name.vi, nameEn: group.name.en, colour: group.colour, required: group.required, groupIds: [], codes: [] },
      d,
      c,
      left: group.required - d - c,
      ...NO_LINES,
    };
  });
}

export const ringAt = (term: number): Segment[] => segments(progressAt(term));
