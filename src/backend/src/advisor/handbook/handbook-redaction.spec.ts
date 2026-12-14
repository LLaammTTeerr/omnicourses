import { describe, expect, it } from 'vitest';
import { personNames, redactionRule } from './handbook-redaction.js';

describe('redaction rules', () => {
  it.each([
    ['an e-mail address', 'Liên hệ: hotro@example.edu.vn', 'email'],
    ['a landline', 'ĐT: (028) 1234 5678', 'phone'],
    ['a mobile number', 'Hotline 0901.234.567', 'phone'],
    ['an extension', 'Số nội bộ 123', 'phone'],
    ['an academic title before a name', 'PGS.TS. Trịnh Văn Thử', 'academic_title'],
    ['a spelled-out title', 'Thạc sĩ Lục Thị Mẫu', 'academic_title'],
    ['an honorific', 'Ông Khúc Thừa', 'honorific'],
    ['a name with a Đ surname', 'Đoàn Văn Mẫu phụ trách', 'person_name'],
  ])('catches %s', (_what, line, rule) => {
    expect(redactionRule(line)).toBe(rule);
  });

  it.each([
    ['a date range', '06/9 - 14/9/2024: Sinh hoạt đầu khóa'],
    ['a street named after a person', '227 Nguyễn Văn Cừ, Quận 5'],
    ['the city', 'Đại học Quốc gia Thành phố Hồ Chí Minh'],
    ['an organisation', 'Đoàn Thanh niên Cộng sản Hồ Chí Minh'],
    ['a rule with numbers', 'Sinh viên đăng ký tối thiểu 14 tín chỉ/học kỳ'],
  ])('keeps %s', (_what, line) => {
    expect(redactionRule(line)).toBeNull();
    expect(personNames(line)).toEqual([]);
  });

  it('reads a date between a bracketed prefix and a year as a gap, not as a phone number', () => {
    expect(redactionRule('Lịch (08)1/2 2025')).toBeNull();
  });

  it('returns the names it finds, and reads a public name as a gap that glues no neighbours together', () => {
    expect(personNames('Phụ trách: Lục Thị Mẫu')).toEqual(['Lục Thị Mẫu']);
    expect(personNames('ZzHồ Chí MinhLục Thị Mẫu')).toEqual(['Lục Thị Mẫu']);
  });

  it.each([
    ['an address with a numeric local part', 'Email: 12345@example.edu.vn', 'email'],
    ['an address on a numeric host', 'Email: admin@192.168.1.1', 'email'],
    ['a country code written without the plus', 'ĐT 84 28 3835 4080', 'phone'],
    ['a number written without separators', 'Hotline 0901234567', 'phone'],
    ['a number in groups of two', 'Hotline 0901 23 45', 'phone'],
    ['a short number of two groups', 'Gọi 090 1234', 'phone'],
    ['a number after a slash', 'Hotline 12/0901 234 567', 'phone'],
    ['a number with an extension after a slash', 'Hotline 0901234567/1', 'phone'],
    ['an extension in the middle of a line', 'Gọi số nội bộ 123', 'phone'],
    ['an abbreviated title in the middle of a line', 'Trưởng khoa: TS. Mẫu', 'academic_title'],
    ['an abbreviated title with no space before the name', 'Phụ trách: ThS.Mẫu', 'academic_title'],
    ['an abbreviated title with a space before its dot', 'Giảng viên: ThS . Mẫu', 'academic_title'],
    ['a spelled-out title in the middle of a line', 'Liên hệ Thạc sĩ Mẫu', 'academic_title'],
    ['an honorific in the middle of a line', 'Liên hệ Ông Khúc', 'honorific'],
    ['an honorific followed by two spaces', 'Ông  Khúc', 'honorific'],
    ['a spelled-out title followed by two spaces', 'Thạc sĩ  Mẫu', 'academic_title'],
    ['a number glued to a date', 'Hạn 10/09/2024-0901234567', 'phone'],
    ['a number glued between a date and a slash', 'Hotline 1/2-0901234567/12', 'phone'],
  ])('catches %s', (_what, line, rule) => {
    expect(redactionRule(line)).toBe(rule);
  });

  it.each([
    ['a deadline with a time', 'Hạn nộp 10/09/2024 08 30'],
    ['a date with its year after a space', 'Khai giảng 15/09 2024'],
  ])('keeps %s, whose digits are a date and not a phone number', (_what, line) => {
    expect(redactionRule(line)).toBeNull();
  });
});
