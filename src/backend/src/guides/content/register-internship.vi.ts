import { type GuideFile, NEVER_CHECKED } from '../guide-file.js';

export default {
  id: 'register-internship',
  lang: 'vi',
  status: 'published',
  version: 1,
  changeNote: 'Bản đầu tiên. Chưa có ai kiểm tra.',
  lastChecked: NEVER_CHECKED.vi,
  group: 'internship-and-thesis',
  title: 'Đăng ký thực tập',
  keywords: ['thực tập', 'đăng ký thực tập', 'internship', 'khóa luận'],
  summary: 'Đăng ký đợt thực tập để được tính vào chương trình học.',
  when: {
    text: 'Trước học kỳ bạn định đi thực tập.',
    announcement: { label: 'Thông báo Giáo vụ, Chương trình đề án', url: 'https://www.ctda.hcmus.edu.vn/vi/category/thong-bao/tb-giao-vu/' },
  },
  appliesTo: 'Sinh viên chương trình Tiên tiến (APCS).',
  portal: {
    name: 'Trang Chương trình đề án',
    url: 'https://www.ctda.hcmus.edu.vn',
    account: 'Không cần tài khoản',
  },
  steps: [
    { text: 'Đọc thông báo thực tập của học kỳ.' },
    { text: 'Xem các điều kiện trong thông báo và chắc rằng bạn đáp ứng.' },
    { text: 'Chuẩn bị giấy tờ thông báo yêu cầu.' },
    { text: 'Đăng ký theo cách thông báo nêu, rồi kiểm tra đăng ký đã được nhận.' },
  ],
  notes: [{ text: 'Nếu có điều chưa rõ, hỏi Giáo vụ qua giaovu@apcs.fitus.edu.vn.', source: { kind: 'team' } }],
} satisfies GuideFile;
