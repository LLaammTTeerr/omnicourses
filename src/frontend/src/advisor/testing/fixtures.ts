import type { AdvisorAnswer, AdvisorConsent, AdvisorOutcome, AdvisorSegment } from '../api.js';

export const BADGE_EN = 'AI explanation, not an official decision; your audit is the source';

export const answerOf = (segments: AdvisorSegment[], outcome: AdvisorOutcome = 'answered'): AdvisorAnswer => ({
  outcome,
  segments,
  badge: BADGE_EN,
  reasons: [],
  promptVersion: 'advisor-test',
});

export const CHECKED_ANSWER = answerOf([
  { kind: 'engine', text: 'Your plan: term 2 of 2026–2027 has 21 credits; the cap for your program is 22.', citation: null },
  {
    kind: 'passage',
    text: 'Sinh viên được đăng ký tối đa 22 tín chỉ trong một học kỳ chính.\nHọc kỳ hè tối đa 12 tín chỉ.',
    citation: { id: 'qd-1175-2021/d7/k2/b', label: 'Điều 7.2.b', document: 'QĐ 1175/QĐ-KHTN', pages: [12] },
  },
  { kind: 'explanation', text: 'The cap follows the training type of the program.', citation: null },
]);

export const QUOTED_TABLE_AND_FORMULA = answerOf([
  {
    kind: 'passage',
    text: 'a) Giờ của tiết học tại cơ sở 227 Nguyễn Văn Cừ:\n| Buổi sáng | Buổi chiều | Buổi tối |\n| --- | --- | --- |\n| Tiết 1 : 6g40-7g30 | Tiết 7 : 12g30-13g20 | Tiết 13 :18g00-18g50 |\n| Tiết 4 : 9g20-10g10 | Tiết 10: 15g10-16g00 | |',
    citation: { id: 'qd-1175-2021/d6/k7/a', label: 'Điều 6, khoản 7, điểm a', document: 'QĐ 1175/QĐ-KHTN', pages: [5] },
  },
  {
    kind: 'passage',
    text: 'theo công thức sau:\n$$A = \\frac{\\sum_{i=1}^{N} a_i.n_i}{\\sum_{i=1}^{N} n_i}$$\nTrong đó:\nA là điểm trung bình',
    citation: { id: 'qd-1175-2021/d15/k2/a', label: 'Điều 15, khoản 2, điểm a', document: 'QĐ 1175/QĐ-KHTN', pages: [12] },
  },
]);

export const CONSENTED: AdvisorConsent = { consented: true, consentedAt: '2026-12-07T08:00:00.000Z' };
export const NOT_CONSENTED: AdvisorConsent = { consented: false, consentedAt: null };
