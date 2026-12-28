import type { AdvisorAnswer } from '../advisor/api.js';
import type { Lang } from '../locale.js';

export const EXAMPLE_QUESTION: Record<Lang, string> = {
  vi: 'Một học kỳ được đăng ký tối đa bao nhiêu tín chỉ?',
  en: 'How many credits can I take in one term?',
};

const BADGE: Record<Lang, string> = {
  vi: 'Giải thích của AI, không phải quyết định chính thức; bảng xét tốt nghiệp của bạn mới là nguồn chính thức',
  en: 'AI explanation, not an official decision; your audit is the source',
};

const EXPLANATION: Record<Lang, string> = {
  vi: 'APCS là chương trình Tiên tiến, nên tối đa là 22 tín chỉ trong một học kỳ chính.',
  en: 'APCS is an advanced program, so the most is 22 credits in a main term.',
};

const CLAUSE = {
  id: 'qd-1175-2021/d7/k2/b',
  label: 'Điều 7, khoản 2, điểm b',
  pages: [6],
  text: `b) Số tín chỉ đăng ký học tối đa trong học kỳ chính:
- Đối với chương trình Tiên tiến, Liên kết, Chất lượng cao: tối đa là 22 tín chỉ.
- Đối với chương trình đại trà: tối đa là 25 tín chỉ.
- Số tín chỉ đăng ký học tối đa trong học kỳ hè là 12 tín chỉ
- Trong trường hợp đặc biệt sinh viên muốn đăng ký vượt quá số tín chỉ tối đa hoặc ít hơn số tín chỉ tối thiểu trong một học kỳ thì phải có đơn đề nghị, được Khoa đồng ý và Hiệu trưởng chấp thuận.`,
};

export const exampleAnswer = (lang: Lang): AdvisorAnswer => ({
  outcome: 'answered',
  badge: BADGE[lang],
  reasons: [],
  promptVersion: '',
  segments: [
    { kind: 'explanation', text: EXPLANATION[lang], citation: null },
    { kind: 'passage', text: CLAUSE.text, citation: { id: CLAUSE.id, label: CLAUSE.label, document: '1175/QĐ-KHTN', pages: CLAUSE.pages } },
  ],
});
