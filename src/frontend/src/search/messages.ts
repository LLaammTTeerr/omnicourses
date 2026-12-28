import type { Lang } from '../locale.js';
import type { ResultGroupId } from './results.js';

interface SearchMessages {
  title: string;
  placeholder: string;
  groups: Record<ResultGroupId, string>;
  more: (n: number) => string;
  found: (n: number) => string;
  nothing: string;
  coursesFailed: string;
  guidesFailed: string;
  bothFailed: string;
}

export const SEARCH_MESSAGES: Record<Lang, SearchMessages> = {
  vi: {
    title: 'Tìm kiếm',
    placeholder: 'Tìm trang, môn học, hướng dẫn',
    groups: { recent: 'Mở gần đây', screens: 'Trang', courses: 'Môn học', guides: 'Hướng dẫn' },
    more: (n) => `còn ${n}`,
    found: (n) => `${n} kết quả`,
    nothing: 'Không tìm thấy.',
    coursesFailed: 'Không tải được môn học.',
    guidesFailed: 'Không tải được hướng dẫn.',
    bothFailed: 'Không tải được môn học và hướng dẫn.',
  },
  en: {
    title: 'Search',
    placeholder: 'Go to a screen, course or guide',
    groups: { recent: 'Recently opened', screens: 'Screens', courses: 'Courses', guides: 'Guides' },
    more: (n) => `${n} more`,
    found: (n) => (n === 1 ? '1 result' : `${n} results`),
    nothing: 'Nothing matches.',
    coursesFailed: 'Could not load the courses.',
    guidesFailed: 'Could not load the guides.',
    bothFailed: 'Could not load the courses and guides.',
  },
};
