import { type GuideFile, NEVER_CHECKED } from '../guide-file.js';

export default {
  id: 'request-official-transcript',
  lang: 'vi',
  status: 'published',
  version: 1,
  changeNote: 'Bản đầu tiên. Chưa có ai kiểm tra.',
  lastChecked: NEVER_CHECKED.vi,
  group: 'records-and-certificates',
  title: 'Xin bảng điểm có xác nhận',
  keywords: ['bảng điểm có xác nhận', 'xin bảng điểm', 'bảng điểm chính thức', 'hồ sơ'],
  summary: 'Xin Trường cấp bảng điểm có xác nhận.',
  when: {
    text: 'Khi hồ sơ hoặc nhà tuyển dụng yêu cầu bảng điểm có xác nhận.',
    announcement: { label: 'Thông báo Giáo vụ, Chương trình đề án', url: 'https://www.ctda.hcmus.edu.vn/vi/category/thong-bao/tb-giao-vu/' },
  },
  appliesTo: 'Sinh viên chương trình Tiên tiến (APCS).',
  portal: {
    name: 'Trang Chương trình đề án',
    url: 'https://www.ctda.hcmus.edu.vn',
    account: 'Không cần tài khoản',
  },
  steps: [
    { text: 'Tìm hướng dẫn xin bảng điểm hiện hành ở mục Thông báo Giáo vụ.' },
    { text: 'Chuẩn bị giấy tờ theo hướng dẫn.' },
    { text: 'Gửi yêu cầu theo cách hướng dẫn nêu.' },
    { text: 'Nhận bảng điểm và kiểm tra học phần, điểm số.' },
  ],
  notes: [{ text: 'Nếu có điều chưa rõ, hỏi Giáo vụ qua giaovu@apcs.fitus.edu.vn.', source: { kind: 'team' } }],
} satisfies GuideFile;
