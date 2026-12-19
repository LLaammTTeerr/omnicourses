import { describe, expect, it } from 'vitest';
import { withRomanNumerals, withSpelledNumbers } from './number-reader.js';
import { cleanInput } from './retrieval/text.js';

describe('numbers in words (ADR 0016)', () => {
  it.each([
    ['up to thirty credits', 'up to 30 credits'],
    ['twenty-eight credits', '28 credits'],
    ['one hundred and twenty credits', '120 credits'],
    ['ba mươi tín chỉ', '30 tín chỉ'],
    ['hai mươi tám tín chỉ', '28 tín chỉ'],
    ['mười hai tín chỉ', '12 tín chỉ'],
    ['một trăm hai mươi tín chỉ', '120 tín chỉ'],
    ['ba muoi tin chi', '30 tin chi'],
    ['ba tín chỉ', '3 tín chỉ'],
    ['bốn năm', '4 năm'],
    ['năm phẩy không', '5.0'],
    ['five point zero', '5.0'],
    ['tối đa 三十 tín chỉ', 'tối đa 30 tín chỉ'],
    ['up to two dozen credits', 'up to 24 credits'],
    ['a dozen credits', '12 credits'],
    ['tối đa ba chục tín chỉ', 'tối đa 30 tín chỉ'],
    ['khoảng sáu rưỡi trên các môn', 'khoảng 6.5 trên các môn'],
    ['negative one credits', '-1 credits'],
    ['minus two terms', '-2 terms'],
    ['zero credits', '0 credits'],
    ['above seven across your graded courses', 'above 7 across your graded courses'],
    ['needs no credits at all', 'needs 0 credits at all'],
    ['không cần đăng ký tín chỉ nào', '0 cần đăng ký tín chỉ nào'],
    ['năm tín chỉ mỗi học kỳ', '5 tín chỉ mỗi học kỳ'],
    ['bon muoi tin chi', '40 tin chi'],
    ['mot tram tin chi', '100 tin chi'],
    ['một trăm tín chỉ', '100 tín chỉ'],
    ['nam phay nam', '5.5'],
    ['năm năm', '5 năm'],
    ['năm phần trăm', '5 phần trăm'],
    ['two hundred and five credits', '205 credits'],
    ['one hundred and', '100 and'],
    ['no credit', '0 credit'],
    ['no course', '0 course'],
    ['no subject', '0 subject'],
    ['no module', '0 module'],
    ['no term', '0 term'],
    ['no semester', '0 semester'],
    ['there are no classes left this term', 'there are 0 classes left this term'],
    ['học kỳ này mình không đăng ký môn nào cả', 'học kỳ này mình 0 đăng ký môn nào cả'],
  ])('reads "%s"', (text, expected) => {
    expect(withSpelledNumbers(text)).toBe(expected);
  });

  it.each([
    'sau học kỳ hè',
    'năm học 2024-2025',
    'one of the conditions',
    'students in two programmes',
    'trong một học kỳ',
    'nam sinh viên',
    'there is no clause about parking',
    'two programmes at once may register',
    'không có điều khoản nào',
    'the summer cap is twelve',
    'the answer is negative',
    'one %',
    'and one of the conditions',
  ])('leaves "%s"', (text) => {
    expect(withSpelledNumbers(text)).toBe(text);
  });

  it('reads Roman numerals before a unit, in capitals only', () => {
    expect(withRomanNumerals('Summer-term maximum: XXV credits')).toBe('Summer-term maximum: 25 credits');
    expect(withRomanNumerals('tối đa XII tín chỉ')).toBe('tối đa 12 tín chỉ');
    for (const text of ['Can I take 25 credits?', 'học kỳ II', 'mix credits', 'Part IV of the handbook', 'I credits', 'C credits', 'L credits']) expect(withRomanNumerals(text)).toBe(text);
  });

  it('reads a smaller Roman numeral before a larger one as subtracted', () => {
    expect(withRomanNumerals('XIV credits')).toBe('14 credits');
  });

  it('reads digits of every script as ASCII', () => {
    expect(cleanInput('٣٠ credits, ३० credits, ３０ credits')).toBe('30 credits, 30 credits, 30 credits');
  });
});
