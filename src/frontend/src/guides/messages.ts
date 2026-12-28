import type { Lang } from '../locale.js';
import type { GuideGroup } from './api.js';

interface GuideMessages {
  groups: Record<GuideGroup, string>;
  listTitle: string;
  noPortalAccess: string;
  searchLabel: string;
  searchPlaceholder: string;
  loadFailed: string;
  noGuides: string;
  noMatch: string;
  account: string;
  accountFact: string;
  openPortal: (portal: string) => string;
  outOfDateChip: string;
  checkedOn: (date: string) => string;
  onlyOtherLanguage: string;
  guides: string;
  tasks: string;
  allTasks: string;
  readGuide: string;
  boardLead: string;
  versionTag: (version: number) => string;
  where: string;
  when: string;
  appliesTo: string;
  prepare: string;
  steps: string;
  notes: string;
  source: string;
  teamExperience: string;
  ifPortalDown: string;
  citations: string;
  related: string;
  board: string;
  outOfDateTitle: string;
  outOfDateText: (date: string) => string;
  history: string;
  version: (version: number, by: string) => string;
  fallbackNote: string;
  notFoundTitle: string;
  notFoundText: string;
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
    listTitle: 'Hướng dẫn thủ tục',
    noPortalAccess: 'OmniCourse không bao giờ hỏi mật khẩu cổng của trường.',
    searchLabel: 'Tìm hướng dẫn',
    searchPlaceholder: 'Tên việc hoặc cổng',
    loadFailed: 'Không tải được hướng dẫn.',
    noGuides: 'Chưa có hướng dẫn nào',
    noMatch: 'Chưa có hướng dẫn cho việc này',
    account: 'Tài khoản:',
    accountFact: 'Tài khoản',
    openPortal: (portal) => `Mở ${portal}`,
    outOfDateChip: 'Có thể đã cũ',
    checkedOn: (date) => `Kiểm tra ngày ${date}`,
    onlyOtherLanguage: 'Chỉ có tiếng Anh',
    guides: 'Hướng dẫn',
    tasks: 'Loại việc',
    allTasks: 'Tất cả',
    readGuide: 'Xem hướng dẫn',
    boardLead: 'Mọi liên kết ở một nơi',
    versionTag: (version) => `Phiên bản ${version}`,
    where: 'Làm ở đâu',
    when: 'Khi nào',
    appliesTo: 'Áp dụng cho',
    prepare: 'Cần chuẩn bị',
    steps: 'Các bước',
    notes: 'Lưu ý',
    source: 'Nguồn:',
    teamExperience: 'kinh nghiệm của nhóm OmniCourse',
    ifPortalDown: 'Nếu cổng không vào được',
    citations: 'Văn bản quy định',
    related: 'Xem thêm',
    board: 'Các cổng của trường',
    outOfDateTitle: 'Hướng dẫn này có thể đã cũ',
    outOfDateText: (date) =>
      `Kiểm tra lần cuối ngày ${date}. Nếu cổng hiện khác, hãy làm theo cổng.`,
    history: 'Lần sửa gần nhất',
    version: (version, by) => `Phiên bản ${version}, ${by} kiểm tra`,
    fallbackNote: 'Hướng dẫn này chỉ có tiếng Anh.',
    notFoundTitle: 'Không tìm thấy hướng dẫn',
    notFoundText: 'Hướng dẫn không tồn tại hoặc đã được gỡ',
    allGuides: 'Xem tất cả hướng dẫn',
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
    listTitle: 'School task guides',
    noPortalAccess: 'OmniCourse never asks for your school portal password.',
    searchLabel: 'Search guides',
    searchPlaceholder: 'Task or portal',
    loadFailed: 'Could not load the guides.',
    noGuides: 'No guides yet',
    noMatch: 'No guide covers this yet',
    account: 'Account:',
    accountFact: 'Account',
    openPortal: (portal) => `Open ${portal}`,
    outOfDateChip: 'May be out of date',
    checkedOn: (date) => `Checked on ${date}`,
    onlyOtherLanguage: 'Vietnamese only',
    guides: 'Guides',
    tasks: 'Task',
    allTasks: 'All',
    readGuide: 'Read the guide',
    boardLead: 'Every link in one place',
    versionTag: (version) => `Version ${version}`,
    where: 'Where',
    when: 'When',
    appliesTo: 'Applies to',
    prepare: 'Prepare',
    steps: 'Steps',
    notes: 'Notes',
    source: 'Source:',
    teamExperience: "the OmniCourse team's experience",
    ifPortalDown: 'If the portal is down',
    citations: 'Regulations',
    related: 'See also',
    board: 'School portals',
    outOfDateTitle: 'This guide may be out of date',
    outOfDateText: (date) =>
      `Last checked on ${date}. If the portal shows something else, follow the portal.`,
    history: 'Latest change',
    version: (version, by) => `Version ${version}, checked by ${by}`,
    fallbackNote: 'This guide is in Vietnamese only.',
    notFoundTitle: 'Guide not found',
    notFoundText: 'This guide does not exist or was removed',
    allGuides: 'See all guides',
  },
};
