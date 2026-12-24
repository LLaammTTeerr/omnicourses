import { describe, expect, it } from 'vitest';
import { statesNumber, statesNumberInUnmarkedVietnamese } from './number-reader.js';
import { cleanInput } from './retrieval/text.js';

describe('numbers in an explanation (ADR 0016)', () => {
  it.each([
    'up to thirty credits',
    'twenty-eight credits',
    'one hundred and twenty credits',
    'ba mươi tín chỉ',
    'hai mươi tám tín chỉ',
    'mười hai tín chỉ',
    'một trăm hai mươi tín chỉ',
    'ba muoi tin chi',
    'ba tín chỉ',
    'bốn năm',
    'năm phẩy không',
    'five point zero',
    'one point one',
    'tối đa 三十 tín chỉ',
    'up to two dozen credits',
    'a dozen credits',
    'tối đa ba chục tín chỉ',
    'khoảng sáu rưỡi trên các môn',
    'negative one credits',
    'minus two terms',
    'zero credits',
    'above seven across your graded courses',
    'needs no credits at all',
    'không cần đăng ký tín chỉ nào',
    'năm tín chỉ mỗi học kỳ',
    'tư môn',
    'năm% học phí',
    'bon muoi tin chi',
    'bon-muoi tin chi',
    'nam chuc sinh vien',
    'mot tram tin chi',
    'tram linh nam',
    'tram mot',
    'một trăm tín chỉ',
    'nam phay nam',
    'năm năm',
    'năm phần trăm',
    'two hundred and five credits',
    'one hundred and',
    'no credit',
    'no course',
    'no subject',
    'no module',
    'no term',
    'no semester',
    'there are no classes left this term',
    'học kỳ này mình không đăng ký môn nào cả',
    'students in two programmes',
    'two programmes at once may register',
    'the summer cap is twelve',
    'the answer is negative',
    "o'two credits",
    'năm học 2024-2025',
    'Can I take 25 credits?',
  ])('finds one in "%s"', (text) => {
    expect(statesNumber(text)).toBe(true);
  });

  it.each([
    'sau học kỳ hè',
    'năm học mới',
    'nămmôn',
    'one of the conditions',
    'trong một học kỳ',
    'nam sinh viên',
    'bon phan mon hoc',
    'tram tin chi',
    'there is no clause about parking',
    'không có điều khoản nào',
    'one %',
    'and one of the conditions',
    'constructor courses',
  ])('finds none in "%s"', (text) => {
    expect(statesNumber(text)).toBe(false);
  });

  it.each(['Summer-term maximum: XXV credits', 'tối đa XII tín chỉ', 'XIV credits', 'học kỳ II', 'Part IV of the handbook', 'X credits', 'tối đa V tín chỉ', 'V Tín Chỉ'])(
    'finds a Roman numeral in "%s"',
    (text) => {
      expect(statesNumber(text)).toBe(true);
    },
  );

  it.each(['mix credits', 'I credits', 'C credits', 'L credits', 'x credits', 'section V of the handbook'])('finds no Roman numeral in "%s"', (text) => {
    expect(statesNumber(text)).toBe(false);
  });

  it.each([
    ['Doan nay noi ve phan tram.', true],
    ['HAI chuong trinh', true],
    ['Doan nay noi ve hoc lai.', false],
  ])('reads Vietnamese typed without marks: "%s"', (text, found) => {
    expect(statesNumberInUnmarkedVietnamese(text)).toBe(found);
  });

  it('reads digits of every script as ASCII', () => {
    expect(cleanInput('٣٠ credits, ३० credits, ３０ credits')).toBe('30 credits, 30 credits, 30 credits');
  });
});
