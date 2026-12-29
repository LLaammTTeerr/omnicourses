import type { AdvisorAnswer } from '../advisor/api.js';
import type { Lang } from '../locale.js';

export const EXAMPLE_QUESTION: Record<Lang, string> = {
  vi: 'Mấy điểm thì qua môn?',
  en: 'What score passes a course?',
};

const BADGE: Record<Lang, string> = {
  vi: 'Giải thích của AI, không phải quyết định chính thức; bảng xét tốt nghiệp của bạn mới là nguồn chính thức',
  en: 'AI explanation, not an official decision; your audit is the source',
};

const EXPLANATION: Record<Lang, string> = {
  vi: 'Từ 5,0 điểm trở lên là qua môn, và tín chỉ của môn được cộng vào tín chỉ tích lũy.',
  en: 'A score of 5.0 or more passes, and the course’s credits count toward your total.',
};

const CLAUSE = {
  id: 'qd-1175-2021/d11/k4',
  label: 'Điều 11, khoản 4',
  pages: [10],
  text: '4. Học phần có điểm từ 5,0 (năm) trở lên được xem là học phần đạt, số tín chỉ của học phần này được tính là số tín chỉ tích lũy.',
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
