import type { Curriculum } from '../../curriculum/api.js';
import type { GuideListItem } from '../../guides/api.js';
import { listText } from '../../guides/testing/guide-fixtures.js';
import { CURRICULUM, curriculumCourse, group } from '../../plans/testing/fixtures.js';
import type { SearchScreen } from '../results.js';

export const SCREENS: SearchScreen[] = [
  { route: 'dashboard', icon: 'home', label: { vi: 'Tổng quan', en: 'Dashboard' } },
  { route: 'calendar', icon: 'calendar', label: { vi: 'Lịch', en: 'Calendar' } },
  { route: 'guides', icon: 'book', label: { vi: 'Hướng dẫn', en: 'Guides' } },
];

const MANY_COURSES = 7;
export const SEARCH_CURRICULUM: Curriculum = {
  ...CURRICULUM,
  requirementGroups: [
    group('00000000-0000-4000-8000-000000000a01', 'Kiến thức Math', 'compulsory', [
      { ...curriculumCourse('ZZ101', 'Giải tích thử'), nameEn: 'Calculus (test)' },
      curriculumCourse('ZZ102', 'Đại số thử có một cái tên dài hơn hẳn các môn còn lại để kiểm tra hai dòng chữ'),
    ]),
    group('00000000-0000-4000-8000-000000000a02', 'Kiến thức Computer Science (A): bắt buộc', 'compulsory', [
      { ...curriculumCourse('ZZ101', 'Giải tích thử'), nameEn: 'Calculus (test)' },
      ...Array.from({ length: MANY_COURSES }, (_, i) => curriculumCourse(`YY20${i}`, `Lập trình thử ${i}`)),
    ]),
  ],
};

export const SEARCH_GUIDES: GuideListItem[] = [
  { id: 'zz-reset', group: 'accounts-and-portals', texts: { vi: listText({ title: 'Lấy lại mật khẩu thử' }), en: listText({ title: 'Reset a test password' }) } },
  { id: 'zz-fees', group: 'tuition-and-fees', texts: { vi: listText({ title: 'Đóng học phí thử' }) } },
];

export const STANDINGS = {
  courses: [
    { code: 'ZZ101', transcriptStatus: 'passed', readiness: null, missingPrerequisites: [] },
    { code: 'ZZ102', transcriptStatus: null, readiness: 'locked', missingPrerequisites: ['ZZ101'] },
    { code: 'YY200', transcriptStatus: null, readiness: 'available', missingPrerequisites: [] },
  ],
};

export const SEARCH_ROUTES = {
  'GET /guides': { guides: SEARCH_GUIDES },
  'GET /programs/APCS/curricula/2024': SEARCH_CURRICULUM,
  'GET /programs/APCS/curricula/2024/standing': STANDINGS,
};
