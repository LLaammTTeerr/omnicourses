import { lower } from './retrieval/text.js';

const word = (alternatives: string): string => `(?<!\\p{L})(?:${alternatives})(?!\\p{L})`;
const pattern = (source: string, flags = 'u'): RegExp => new RegExp(source, flags);

const UNIT_EN = '(?:credits?|points?|terms?|semesters?|years?|months?|weeks?|days?|courses?|subjects?|modules?|times|hours?|periods?|percent|%|out of)(?!\\p{L})';
const UNIT_VI = '(?:tín chỉ|tín|tc|điểm|học kỳ|kỳ|năm|tháng|tuần|ngày|môn|học phần|lần|giờ|tiết|phần trăm|%)(?!\\p{L})';

const ROMAN_NUMERAL = /(?<![\p{L}\p{N}])(?=[IVXLCM]{2})M{0,3}(?:CM|C{0,3})(?:XC|XL|L?X{0,3})(?:IX|IV|V?I{0,3})(?![\p{L}\p{N}])/u;
const ONE_ROMAN_LETTER = /(?<![\p{L}\p{N}])[VX](?![\p{L}\p{N}])/gu;
const THEN_UNIT_EN = pattern(`^\\s*${UNIT_EN}`);
const THEN_UNIT_VI = pattern(`^\\s*${UNIT_VI}`, 'iu');

const LISTED_WORDS = [
  'zero', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen',
  'seventeen', 'eighteen', 'nineteen', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety', 'hundreds?', 'thousands?', 'millions?',
  'dozens?', 'half', 'halves', 'quarters?', 'twice', 'thrice', 'triple', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth',
  'eleventh', 'twelfth', 'percent', 'per cent', 'percentage', 'minus', 'negative',
  'hai', 'ba', 'bốn', 'sáu', 'bảy', 'bẩy', 'tám', 'chín', 'mười', 'mươi', 'trăm', 'nghìn', 'ngàn', 'triệu', 'chục', 'rưỡi', 'nửa', 'lăm', 'mốt', 'phần trăm', 'gấp đôi', 'gấp ba',
];
const LISTED_WORDS_UNMARKED = ['hai', 'muoi', 'tram', 'nghin', 'chuc', 'ruoi', 'phan tram'];
const DIGIT_VI = '(?:một|mốt|hai|ba|bốn|tư|năm|lăm|sáu|bảy|bẩy|tám|chín|mot|bon|tu|nam|lam|sau|bay|tam|chin)';
const DIGIT_BESIDE_A_POINT = `(?:${DIGIT_VI}|không|khong|mười|muoi|zero|one|two|three|four|five|six|seven|eight|nine|ten)`;

const NUMBERS_IN_WORDS = [
  /[〇零一二两兩三四五六七八九十百千]/u,
  /(?<!\p{L})no(?=\s+(?:credits?|courses?|subjects?|modules?|terms?|semesters?|classes)(?!\p{L}))/u,
  /(?<!\p{L})(?:không|khong)(?=(?:\s+\p{L}+){0,3}?\s+(?:tín chỉ|tin chi|học phần|hoc phan|môn|mon|học kỳ|hoc ky|kỳ|ky)\s+(?:nào|nao)(?!\p{L}))/u,
  pattern(word(LISTED_WORDS.join('|'))),
  pattern(word(`${DIGIT_BESIDE_A_POINT}\\s+(?:phẩy|phay|chấm|cham|point)\\s+${DIGIT_BESIDE_A_POINT}`)),
  pattern(`${word('năm|tư')}(?=\\s*${UNIT_VI})`),
  pattern(word(`${DIGIT_VI}[\\s-]+(?:muoi|chuc|tram)|tram[\\s-]+(?:${DIGIT_VI}|tram|không|khong|linh|lẻ|le)`)),
];
const UNMARKED_NUMBER_WORD = pattern(word(LISTED_WORDS_UNMARKED.join('|')));

function hasRomanLetterBeforeUnit(text: string): boolean {
  return [...text.matchAll(ONE_ROMAN_LETTER)].some(({ index }) => {
    const after = text.slice(index + 1);
    return THEN_UNIT_EN.test(after) || THEN_UNIT_VI.test(after);
  });
}

export function statesNumber(text: string): boolean {
  if (/\p{N}/u.test(text) || ROMAN_NUMERAL.test(text) || hasRomanLetterBeforeUnit(text)) return true;
  const lowered = lower(text);
  return NUMBERS_IN_WORDS.some((words) => words.test(lowered));
}

export const statesNumberInUnmarkedVietnamese = (text: string): boolean => UNMARKED_NUMBER_WORD.test(lower(text));
