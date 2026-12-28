import { type GuideFile, NEVER_CHECKED } from '../guide-file.js';

export default {
  id: 'find-timetable',
  lang: 'vi',
  status: 'published',
  version: 1,
  changeNote: 'Bản đầu tiên. Chưa có ai kiểm tra.',
  lastChecked: NEVER_CHECKED.vi,
  group: 'timetable-and-exams',
  title: 'Xem thời khóa biểu và lịch thi',
  keywords: ['thời khóa biểu', 'lịch học', 'lịch thi', 'thi'],
  summary: 'Xem giờ học của các lớp và nơi tìm lịch thi.',
  when: {
    text: 'Sau khi đăng ký học phần, và xem lại trước kỳ thi.',
    announcement: { label: 'Thông báo Giáo vụ, Chương trình đề án', url: 'https://www.ctda.hcmus.edu.vn/vi/category/thong-bao/tb-giao-vu/' },
  },
  appliesTo: 'Sinh viên chương trình Tiên tiến (APCS).',
  portal: {
    name: 'Portal Chương trình đề án',
    url: 'https://portal.ctdb.hcmus.edu.vn',
    account: 'Mã số sinh viên và mật khẩu Portal Chương trình đề án',
  },
  steps: [
    { text: 'Mở Portal Chương trình đề án và đăng nhập.' },
    { text: 'Trên menu, chọn “SINH VIÊN” → “Đăng Ký Học Phần” → “Kết Quả ĐKHP”, rồi chọn học kỳ.' },
    { text: 'Xem giờ lý thuyết và thực hành ở “Lịch LT” và “Lịch TH”.' },
    { text: 'Về lịch thi, tìm thông báo lịch thi của học kỳ ở mục Thông báo Giáo vụ.' },
  ],
  notes: [{ text: 'Nếu có điều chưa rõ, hỏi Giáo vụ qua giaovu@apcs.fitus.edu.vn.', source: { kind: 'team' } }],
} satisfies GuideFile;
