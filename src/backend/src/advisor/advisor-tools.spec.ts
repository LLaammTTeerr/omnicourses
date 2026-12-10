import { describe, expect, it } from 'vitest';
import type { PublishedGuide } from './advisor-sources.js';
import { GUIDE_LIMIT, matchGuides } from './advisor-tools.js';

const guide = (id: string, title: string, keywords: string[] = []): PublishedGuide => ({ id, texts: { en: { title, keywords, version: 1, outOfDate: false } } });

describe('matchGuides', () => {
  const PAY = guide('zz-pay', 'Pay your tuition', ['tuition fee', 'bank transfer']);
  const GRADES = { id: 'zz-grades', texts: { vi: { title: 'Xem điểm', keywords: ['bảng điểm'], version: 1, outOfDate: false } } };

  it('matches the title and the keywords, in either language and with or without marks', () => {
    expect(matchGuides('How do I pay the tuition fee?', [GRADES, PAY])).toEqual([PAY]);
    expect(matchGuides('xem diem o dau', [PAY, GRADES])).toEqual([GRADES]);
  });

  it('puts the guide that shares the most words first', () => {
    const FEE = guide('zz-fee', 'Fee receipts');
    expect(matchGuides('tuition fee by bank transfer', [FEE, PAY]).map((g) => g.id)).toEqual(['zz-pay', 'zz-fee']);
  });

  it('finds nothing on stopwords alone, and nothing outside the guides', () => {
    expect(matchGuides('how do I do this', [PAY, GRADES])).toEqual([]);
    expect(matchGuides('parking permit', [PAY, GRADES])).toEqual([]);
  });

  it(`returns at most ${GUIDE_LIMIT} guides`, () => {
    const many = Array.from({ length: GUIDE_LIMIT + 2 }, (_, i) => guide(`zz-${i}`, `Portal task ${i}`));
    expect(matchGuides('portal', many)).toHaveLength(GUIDE_LIMIT);
  });
});
