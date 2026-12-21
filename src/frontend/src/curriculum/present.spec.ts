import { describe, expect, it } from 'vitest';
import type { RequirementGroup, RequirementGroupKind } from './api.js';
import { fold, groupColour, localGroupName, localGroupNotes, matches, orderGroups } from './present.js';

const group = (name: string, kind: RequirementGroupKind = 'compulsory'): RequirementGroup => ({
  id: name,
  name,
  nameEn: null,
  kind,
  creditsTotal: null,
  creditsTotalMin: null,
  officialNotes: null,
  officialNotesEn: null,
  options: [],
  courses: [],
});

const APCS: [string, RequirementGroupKind, string][] = [
  ['Khoa học máy tính (A): bắt buộc', 'compulsory', 'core'],
  ['Khoa học máy tính (A): tự chọn', 'elective', 'elec'],
  ['Toán học', 'compulsory', 'math'],
  ['Kiến thức ngoài Khoa học máy tính', 'compulsory', 'gen'],
  ['Vật lý', 'compulsory', 'phys'],
  ['Tốt nghiệp', 'elective', 'thesis'],
  ['Tự chọn Khoa học máy tính (C)', 'elective', 'elec'],
  ['Tự chọn Toán học (B)', 'elective', 'math'],
];

describe('fold and matches', () => {
  it('drops diacritics and case, đ included', () => {
    expect(fold('Học Máy ĐẠI CƯƠNG')).toBe('hoc may dai cuong');
  });

  it('finds a course by code or name, typed without diacritics, word by word', () => {
    expect(matches('hoc may', 'ZZ414', 'Học máy')).toBe(true);
    expect(matches('may hoc', 'ZZ414', 'Học máy')).toBe(true);
    expect(matches('zz41', 'ZZ414', 'Học máy')).toBe(true);
    expect(matches('machine', 'ZZ414', 'Học máy', 'Machine learning')).toBe(true);
    expect(matches('hoc mat', 'ZZ414', 'Học máy')).toBe(false);
    expect(matches('  ', 'ZZ414', null)).toBe(true);
  });
});

describe('groupColour', () => {
  it.each(APCS)('colours %j (%s) as %s', (name, kind, colour) => {
    expect(groupColour(group(name, kind))).toBe(colour);
  });

  it('falls back on the kind for a heading it does not know', () => {
    expect(groupColour(group('Nhóm khác', 'compulsory'))).toBe('core');
    expect(groupColour(group('Nhóm khác', 'elective'))).toBe('elec');
  });
});

describe('orderGroups', () => {
  it('follows the design order of colours, compulsory first, then the heading', () => {
    const ordered = orderGroups(APCS.map(([name, kind]) => group(name, kind))).map((g) => g.name);
    expect(ordered).toEqual([
      'Khoa học máy tính (A): bắt buộc',
      'Toán học',
      'Tự chọn Toán học (B)',
      'Vật lý',
      'Kiến thức ngoài Khoa học máy tính',
      'Khoa học máy tính (A): tự chọn',
      'Tự chọn Khoa học máy tính (C)',
      'Tốt nghiệp',
    ]);
  });
});

describe('localGroupName and localGroupNotes (#747)', () => {
  const math = { ...group('Toán học'), nameEn: 'Mathematics', officialNotes: '4 học phần', officialNotesEn: '4 courses' };

  it('show the English name and notes in English, and the Vietnamese ones in Vietnamese', () => {
    expect([localGroupName(math, 'en'), localGroupNotes(math, 'en')]).toEqual(['Mathematics', '4 courses']);
    expect([localGroupName(math, 'vi'), localGroupNotes(math, 'vi')]).toEqual(['Toán học', '4 học phần']);
  });

  it('fall back on the Vietnamese name and notes when no English is recorded', () => {
    const unnamed = { ...math, nameEn: null, officialNotesEn: null };
    expect([localGroupName(unnamed, 'en'), localGroupNotes(unnamed, 'en')]).toEqual(['Toán học', '4 học phần']);
  });
});
