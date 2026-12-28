import type { Lang } from '../../locale.js';

export interface OverviewMessages {
  heading: string;
  loadFailed: string;
  columns: { cohort: string; groups: string; courses: string; prerequisites: string; terms: string };
  missing: (count: number) => string;
  complete: string;
  noCurriculum: string;
  readFailed: string;
  noNextDate: string;
}

export const OVERVIEW_MESSAGES: Record<Lang, OverviewMessages> = {
  vi: {
    heading: 'Dữ liệu còn thiếu theo chương trình',
    loadFailed: 'Chưa tải được các chương trình bạn quản trị.',
    columns: { cohort: 'Khóa', groups: 'Nhóm', courses: 'Học phần', prerequisites: 'Tiên quyết', terms: 'Kỳ mở' },
    missing: (count) => `Thiếu ${count}`,
    complete: 'Đủ',
    noCurriculum: 'Chưa có chương trình đào tạo',
    readFailed: 'Không tải được',
    noNextDate: 'Chưa có mốc sắp tới',
  },
  en: {
    heading: 'Missing data by program',
    loadFailed: 'Could not load the programs you administer.',
    columns: { cohort: 'Cohort', groups: 'Groups', courses: 'Courses', prerequisites: 'Prerequisites', terms: 'Offering terms' },
    missing: (count) => `${count} missing`,
    complete: 'Complete',
    noCurriculum: 'No curriculum yet',
    readFailed: 'Could not load',
    noNextDate: 'No upcoming date',
  },
};
