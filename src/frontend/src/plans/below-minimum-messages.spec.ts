import { describe, expect, it } from 'vitest';
import { issue } from './testing/fixtures.js';
import { type IssueContext, PLANNER_MESSAGES } from './messages.js';

describe('the planner’s words for a term outside the credit caps (#496)', () => {
  const ctx: IssueContext = { requirementName: () => null };
  const below = issue({ code: 'load_below_minimum', kind: 'flag', credits: 7, limit: 9 });
  const above = issue({ code: 'load_above_maximum', kind: 'flag', credits: 23, limit: 22 });

  it('warns that registering below the minimum needs the school’s written approval, in both languages', () => {
    expect(PLANNER_MESSAGES.vi.issue.load_below_minimum(below, ctx)).toBe('7 tín chỉ, dưới mức tối thiểu 9 tín chỉ. Đăng ký dưới mức tối thiểu cần có văn bản chấp thuận của trường.');
    expect(PLANNER_MESSAGES.en.issue.load_below_minimum(below, ctx)).toBe('7 credits, below the minimum of 9. Registering below the minimum needs the school’s written approval.');
  });

  it('keeps the petition route above the maximum', () => {
    expect(PLANNER_MESSAGES.vi.issue.load_above_maximum(above, ctx)).toBe('23 tín chỉ, vượt mức tối đa 22 tín chỉ. Được phép nếu có đơn được duyệt.');
    expect(PLANNER_MESSAGES.en.issue.load_above_maximum(above, ctx)).toBe('23 credits, above the maximum of 22. A petition can allow it.');
  });
});
