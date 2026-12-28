import type { Lang } from '../locale.js';
import type { IconName } from '../shell/icons.js';

interface LandingCopy {
  title: string;
  lead: string;
  start: string;
  open: string;
  guides: string;
  rule: string;
  ask: string;
  groups: string;
  promises: { icon: IconName; title: string; text?: string }[];
  end: string;
}

export const LANDING_COPY: Record<Lang, LandingCopy> = {
  vi: {
    title: 'Biết chính xác còn thiếu gì để tốt nghiệp.',
    lead: 'Cho sinh viên HCMUS. Dán bảng điểm vào là thấy ngay.',
    start: 'Tạo tài khoản',
    open: 'Mở tổng quan',
    guides: 'Hướng dẫn thủ tục',
    rule: 'Lộ trình sai quy chế là báo ngay.',
    ask: 'Hỏi quy chế, nhận lại đúng điều khoản.',
    groups: 'Mở từng nhóm, thấy đúng môn còn thiếu.',
    promises: [
      { icon: 'shield', title: 'AI không quyết định thay quy chế.', text: 'Môn tiên quyết, giới hạn tín chỉ và điều kiện tốt nghiệp được tính theo quy chế của trường.' },
      { icon: 'key', title: 'Không bao giờ hỏi mật khẩu cổng trường.' },
      { icon: 'lock', title: 'Hồ sơ gửi cho AI không có tên và MSSV của bạn.', text: 'Trợ lý nhận chương trình, khóa, môn học, học kỳ, điểm, kết quả xét tốt nghiệp và lộ trình, chỉ sau khi bạn đồng ý.' },
    ],
    end: 'Bắt đầu từ bảng điểm của bạn.',
  },
  en: {
    title: 'Know exactly what you still need to graduate.',
    lead: 'For HCMUS students. Paste your transcript and see it at once.',
    start: 'Create account',
    open: 'Open your dashboard',
    guides: 'School task guides',
    rule: 'A plan that breaks a rule says so at once.',
    ask: 'Ask about a rule and get the exact clause.',
    groups: 'Open a group to see the courses still missing.',
    promises: [
      { icon: 'shield', title: 'AI never decides a rule.', text: 'Prerequisites, credit limits and graduation are worked out from the school’s regulation.' },
      { icon: 'key', title: 'We never ask for your portal password.' },
      { icon: 'lock', title: 'The record we send to the AI has no name or student ID.', text: 'The advisor gets your program, cohort, courses, terms, grades, audit and plans, and only after you agree.' },
    ],
    end: 'Start with your own transcript.',
  },
};
