const EMAIL = /[\p{L}\p{N}._%+-]+@[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)+/u;
const DATE = /\b\d{1,2}\s*\/\s*\d{1,2}(?:\s*\/\s*\d{2,4})?\b/gu;
const PHONE = /(?:\+?84|\(?0\d{1,3}\)?)[\s.]?\d{2,4}[\s.]?\d{2,4}(?:[\s.]?\d{2,4})?/u;
const EXTENSION = /(?<![\p{L}\p{N}])(?:ext|số nội bộ|phím)(?![\p{L}\p{N}])/iu;
const ACADEMIC_TITLE = /(?:^|[\s(,;:])(?:PGS|GS|TS|ThS|CN|KS|BS|NCS)\s?\.\s?(?:TS\.?\s?)?\p{Lu}|(?<![\p{L}\p{N}])(?:Thạc sĩ|Tiến sĩ|Giáo sư|Phó giáo sư)\s+\p{Lu}/u;
const HONORIFIC = /(?<![\p{L}\p{N}])(?:Ông|Bà)\s+\p{Lu}\p{Ll}+/u;
const SURNAMES =
  'Nguyễn|Trần|Lê|Phạm|Hoàng|Huỳnh|Phan|Vũ|Võ|Đặng|Bùi|Đỗ|Hồ|Ngô|Dương|Lý|Đinh|Lâm|Mai|Trương|Tô|Hà|Cao|Châu|Tạ|Thái|Đoàn|Lương|Kiều|Quách|Trịnh|Đào|Chu|Tăng|Lưu|Văn|Từ|Triệu|Tôn|Mạc|Khúc|Phùng|Vương|Âu|Diệp|Ung|Thân|Giang|Hứa|Lục|Doãn';
const PERSON_NAME = new RegExp(`(?<!\\d\\s?)(?<![\\p{L}\\p{N}])(?:${SURNAMES})(?:\\s+\\p{Lu}\\p{Ll}*){2,3}(?![\\p{L}\\p{N}])`, 'gu');
const PUBLIC_NAMES = [
  'Hồ Chí Minh',
  'Nguyễn Văn Cừ',
  'Đoàn Thanh Niên',
  'Đoàn Thanh niên',
  'Lê Duẩn',
  'Lê Lợi',
  'Trần Hưng Đạo',
  'Võ Văn Ngân',
  'Hà Nội',
];

export type RedactionRule = 'email' | 'phone' | 'academic_title' | 'honorific' | 'person_name';

export function redactionRule(line: string): RedactionRule | null {
  if (EMAIL.test(line)) return 'email';
  const withoutDates = line.replace(DATE, ' ');
  if (PHONE.test(withoutDates) || EXTENSION.test(line)) return 'phone';
  if (ACADEMIC_TITLE.test(line)) return 'academic_title';
  if (HONORIFIC.test(line)) return 'honorific';
  if (personNames(line).length > 0) return 'person_name';
  return null;
}

export function personNames(line: string): string[] {
  let rest = line;
  for (const name of PUBLIC_NAMES) rest = rest.split(name).join(' ');
  return [...rest.matchAll(PERSON_NAME)].map((m) => m[0]);
}
