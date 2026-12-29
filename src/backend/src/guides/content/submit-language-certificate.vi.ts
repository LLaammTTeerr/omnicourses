import { type GuideFile, NEVER_CHECKED } from '../guide-file.js';

export default {
  id: 'submit-language-certificate',
  lang: 'vi',
  status: 'published',
  version: 1,
  changeNote: 'Bản đầu tiên. Chưa có ai kiểm tra.',
  lastChecked: NEVER_CHECKED.vi,
  group: 'graduation',
  title: 'Nộp chứng chỉ ngoại ngữ',
  keywords: ['chứng chỉ ngoại ngữ', 'nộp chứng chỉ', 'tiếng anh', 'ielts', 'toeic'],
  summary: 'Nộp chứng chỉ ngoại ngữ để Trường ghi nhận.',
  when: {
    text: 'Khi bạn đã có chứng chỉ, và trước khi đăng ký xét tốt nghiệp.',
    announcement: { label: 'Thông báo Giáo vụ, Chương trình đề án', url: 'https://www.ctda.hcmus.edu.vn/vi/category/thong-bao/tb-giao-vu/' },
  },
  appliesTo: 'Sinh viên chương trình Tiên tiến (APCS).',
  portal: {
    name: 'Trang Chương trình đề án',
    url: 'https://www.ctda.hcmus.edu.vn',
    account: 'Không cần tài khoản',
  },
  steps: [
    { text: 'Đọc thông báo về chứng chỉ ngoại ngữ.' },
    { text: 'Kiểm tra chứng chỉ của bạn thuộc loại được chấp nhận và còn hiệu lực.' },
    { text: 'Chuẩn bị bản sao theo thông báo.' },
    { text: 'Nộp theo cách thông báo nêu, rồi kiểm tra chứng chỉ đã được ghi nhận.' },
  ],
  notes: [{ text: 'Nếu có điều chưa rõ, hỏi Giáo vụ qua giaovu@apcs.fitus.edu.vn.', source: { kind: 'team' } }],
} satisfies GuideFile;
