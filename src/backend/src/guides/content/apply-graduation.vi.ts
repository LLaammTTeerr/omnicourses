import { type GuideFile, NEVER_CHECKED } from '../guide-file.js';

export default {
  id: 'apply-graduation',
  lang: 'vi',
  status: 'published',
  version: 1,
  changeNote: 'Bản đầu tiên. Chưa có ai kiểm tra.',
  lastChecked: NEVER_CHECKED.vi,
  group: 'graduation',
  title: 'Đăng ký xét tốt nghiệp',
  keywords: ['tốt nghiệp', 'xét tốt nghiệp', 'đăng ký tốt nghiệp', 'bằng'],
  summary: 'Đề nghị Trường xét tốt nghiệp cho bạn.',
  when: {
    text: 'Khi bạn sắp hoàn thành chương trình học.',
    announcement: { label: 'Thông báo Giáo vụ, Chương trình đề án', url: 'https://www.ctda.hcmus.edu.vn/vi/category/thong-bao/tb-giao-vu/' },
  },
  appliesTo: 'Sinh viên chương trình Tiên tiến (APCS).',
  portal: {
    name: 'Trang Chương trình đề án',
    url: 'https://www.ctda.hcmus.edu.vn',
    account: 'Không cần tài khoản',
  },
  steps: [
    { text: 'Đọc thông báo xét tốt nghiệp của đợt hiện tại.' },
    { text: 'Đối chiếu học phần và chứng chỉ của bạn với điều kiện trong thông báo.' },
    { text: 'Chuẩn bị giấy tờ thông báo yêu cầu.' },
    { text: 'Đăng ký theo cách thông báo nêu, rồi kiểm tra kết quả được công bố.' },
  ],
  notes: [{ text: 'Nếu có điều chưa rõ, hỏi Giáo vụ qua giaovu@apcs.fitus.edu.vn.', source: { kind: 'team' } }],
} satisfies GuideFile;
