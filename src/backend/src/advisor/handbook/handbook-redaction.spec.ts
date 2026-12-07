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
});
