import type { Lang } from '../locale.js';
import type { GuideGroup } from './api.js';

interface GuideMessages {
  groups: Record<GuideGroup, string>;
  searchLabel: string;
  loadFailed: string;
  noGuides: string;
  noMatch: string;
  account: string;
  openPortal: (portal: string) => string;
  outOfDateChip: string;
  onlyOtherLanguage: string;
  guides: string;
  tasks: string;
  allTasks: string;
  readGuide: string;
  portal: string;
  where: string;
  when: string;
  appliesTo: string;
  prepare: string;
  steps: string;
  notes: string;
  teamExperience: string;
  ifPortalDown: string;
  citations: string;
  related: string;
  board: string;
  outOfDateText: (date: string) => string;
  notChecked: string;
  notCheckedText: string;
  history: string;
  version: string;
  lastChecked: string;
  checkedBy: (by: string) => string;
  fallbackNote: string;
  notFoundTitle: string;
  allGuides: string;
}

export const GUIDE_MESSAGES: Record<Lang, GuideMessages> = {
  vi: {
    groups: {
      'accounts-and-portals': 'Tài khoản',
      registration: 'Đăng ký môn học',
      'timetable-and-exams': 'Thời khóa biểu và lịch thi',
      'tuition-and-fees': 'Học phí và lệ phí',
      'records-and-certificates': 'Bảng điểm và giấy xác nhận',
      scholarships: 'Học bổng',
      'internship-and-thesis': 'Thực tập và khóa luận',
      graduation: 'Tốt nghiệp',
    },
    searchLabel: 'Tìm hướng dẫn',
    loadFailed: 'Không tải được hướng dẫn.',
    noGuides: 'Chưa có hướng dẫn nào',
    noMatch: 'Chưa có hướng dẫn cho việc này',
    account: 'Tài khoản',
    openPortal: (portal) => `Mở ${portal}`,
    outOfDateChip: 'Có thể đã cũ',
    onlyOtherLanguage: 'Chỉ có tiếng Anh',
    guides: 'Hướng dẫn',
    tasks: 'Loại việc',
    allTasks: 'Tất cả',
    readGuide: 'Xem hướng dẫn',
    portal: 'Cổng',
    where: 'Làm ở đâu',
    when: 'Khi nào',
    appliesTo: 'Áp dụng cho',
    prepare: 'Cần chuẩn bị',
    steps: 'Các bước',
    notes: 'Lưu ý',
    teamExperience: 'Kinh nghiệm của nhóm OmniCourse',
    ifPortalDown: 'Nếu cổng không vào được',
    citations: 'Văn bản quy định',
    related: 'Xem thêm',
    board: 'Các cổng của trường',
    outOfDateText: (date) => `Hướng dẫn có thể đã cũ. Kiểm tra lần cuối ngày ${date}.`,
    notChecked: 'Chưa được kiểm tra',
    notCheckedText: 'Chưa ai đối chiếu các bước này với trang của trường.',
    history: 'Lần sửa gần nhất',
    version: 'Phiên bản',
    lastChecked: 'Kiểm tra lần cuối',
    checkedBy: (by) => `${by} kiểm tra`,
    fallbackNote: 'Hướng dẫn này chỉ có tiếng Anh.',
    notFoundTitle: 'Không tìm thấy hướng dẫn',
    allGuides: 'Tất cả hướng dẫn',
  },
  en: {
    groups: {
      'accounts-and-portals': 'Accounts and portals',
      registration: 'Registration',
      'timetable-and-exams': 'Timetable and exams',
      'tuition-and-fees': 'Tuition and fees',
      'records-and-certificates': 'Records and certificates',
      scholarships: 'Scholarships',
      'internship-and-thesis': 'Internship and thesis',
      graduation: 'Graduation',
    },
    searchLabel: 'Search guides',
    loadFailed: 'Could not load the guides.',
    noGuides: 'No guides yet',
    noMatch: 'No guide covers this yet',
    account: 'Account',
    openPortal: (portal) => `Open ${portal}`,
    outOfDateChip: 'May be out of date',
    onlyOtherLanguage: 'Vietnamese only',
    guides: 'Guides',
    tasks: 'Task',
    allTasks: 'All',
    readGuide: 'Read the guide',
    portal: 'Portal',
    where: 'Where',
    when: 'When',
    appliesTo: 'Applies to',
    prepare: 'Prepare',
    steps: 'Steps',
    notes: 'Notes',
    teamExperience: "The OmniCourse team's experience",
    ifPortalDown: 'If the portal is down',
    citations: 'Regulations',
    related: 'See also',
    board: 'School portals',
    outOfDateText: (date) => `This guide may be out of date. Last checked on ${date}.`,
    notChecked: 'Not checked yet',
    notCheckedText: 'Nobody has checked these steps against the school’s pages yet.',
    history: 'Latest change',
    version: 'Version',
    lastChecked: 'Last checked',
    checkedBy: (by) => `Checked by ${by}`,
    fallbackNote: 'This guide is in Vietnamese only.',
    notFoundTitle: 'Guide not found',
    allGuides: 'All guides',
  },
};
