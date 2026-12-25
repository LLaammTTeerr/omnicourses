import { foldKeepingLength } from './retrieval/text.js';

export const PLACEHOLDERS = {
  password: '[password removed]',
  code: '[verification code removed]',
  studentId: '[student ID removed]',
  nationalId: '[ID number removed]',
  email: '[email removed]',
  phone: '[phone removed]',
  address: '[address removed]',
  dateOfBirth: '[date of birth removed]',
} as const;
type Kind = keyof typeof PLACEHOLDERS;

const L = '\\p{L}';
const cue = (alternatives: string): string => `(?<![\\p{L}\\p{N}])(?:${alternatives.replace(/ /g, '\\s*')})(?![\\p{L}])`;

const STRONG_CUE = 'mat khau|mat ma|passwords?|passwd|passcode|pass word|secret|credentials?';
const WEAK_CUE = 'mk|pwd|pw|pass|pin|ma pin';
const CODE_CUE = 'otp|ma otp|ma xac thuc|ma xac nhan|ma bao mat|verification code|one time code|one-time code|security code|auth code|authentication code|2fa code';
const LOGIN_CUE = `${STRONG_CUE}|${WEAK_CUE}|login|log in|sign in|dang nhap|username|user|tai khoan|account`;
const ID_CUE = 'mssv|msv|ma so sinh vien|ma sinh vien|ma so sv|ma sv|sv|student id|student number|student no';
const NATIONAL_ID_CUE =
  'cccd|cmnd|cmt|can cuoc|can cuoc cong dan|chung minh nhan dan|chung minh thu|so dinh danh|ma dinh danh|citizen id|national id|id card|identity card|identity number|id number|passport|ho chieu';
const DOB_CUE = 'ngay sinh|sinh ngay|sinh nam|sinh vao|date of birth|dob|birthday|birth date|born';
const ADDRESS_CUE =
  'dia chi|nha (?:minh|toi|em|tui|tao) (?:o|tai)|(?:minh|toi|em|tui) (?:dang )?(?:song|o|tro) (?:o |tai )?|i live (?:at|in|on)|i stay at|live at|my (?:home )?address(?: is)?|home address(?: is)?|address(?: is)?';

const SPACE_OR_COMMA = '[\\s,]';
const filler = (n: number, gap = SPACE_OR_COMMA) => `(?:${gap}+(?!(?:la|is|was|are|=)(?!${L}))[^\\s,:="'“”‘’.!?;]+){0,${n}}?`;
const WORDS_BEFORE_SEPARATOR = 10;
const SEPARATOR = `${SPACE_OR_COMMA}*(?:(?:la|is|was|are)(?!${L})|[:=])\\s*`;
const POSSESSIVE = `(?:['’]s)`;
const ID_SEPARATOR = `${SPACE_OR_COMMA}*(?:(?:la|is|was|are)(?!${L})|[:=#-])`;
const WORD_AND_ITS_COMMAS = '[^\\s,]+,*(?!,)';
const LONGEST_CAPTURE = 64;
const QUOTED = `["'“‘]([^"'”’\\n]{1,${LONGEST_CAPTURE}}|[^\\s"'“”‘’]{${LONGEST_CAPTURE + 1},})["'”’]`;
const BARE_CHAR = `[^\\s"'“”‘’]`;
const BARE = `(${BARE_CHAR}{1,${LONGEST_CAPTURE}})`;
const REST_OF_BARE = new RegExp(`${BARE_CHAR}*`, 'uy');
const REST_OF_RUN = /\S*/uy;
const LONGEST_ID_DIGITS = 20;
const FEWEST_DIGITS_AFTER_NATIONAL_ID_CUE = 9;
const FEWEST_DIGITS_AFTER_STUDENT_ID_CUE = 5;
const DIGIT_GAP = '[\\s.\\-/]';
const NOT_INSIDE_A_NUMBER = `(?<!\\d${DIGIT_GAP}?)`;
const WHOLE_DIGIT_RUN = (fewest: number) => `${NOT_INSIDE_A_NUMBER}(\\d(?:${DIGIT_GAP}?\\d){${fewest - 1},})(?![\\d]|[.,]\\d)`;
const WIDE_DIGIT_GAP = '(?:\\s+|[.\\-/])';
const WIDE_DIGIT_RUN = (fewest: number) => `${NOT_INSIDE_A_NUMBER}(\\d(?:${WIDE_DIGIT_GAP}?\\d){${fewest - 1},})(?!\\d)`;
const PHONE = '((?:\\(\\s*\\+?84\\s*\\)|\\+?84|0)(?:[\\s./-]?\\d){9,10})(?![\\d]|[.,]\\d)';
const SCHOOL_YEAR = '(?:19|20)\\d{2}';
const NOT_SCHOOL_YEARS = `(?!${SCHOOL_YEAR}(?:${WIDE_DIGIT_GAP}${SCHOOL_YEAR})+(?!\\d))`;
const ID_IN_LONG_GROUPS = `${NOT_SCHOOL_YEARS}(\\d{4,}(?:${WIDE_DIGIT_GAP}\\d{4,})+)(?!\\d)`;
const COHORT = '\\s+k\\d{2}\\s+';
const DECIMAL_POINT = '(?<!\\d)\\d{1,2}\\.';
const DECIMAL_COMMA_INSIDE_A_LINE = `[^\\n\\d.,\\p{L}]\\d{1,2},(?=\\d+(?!\\d|,\\S))`;
const NOT_IN_A_DECIMAL = `(?<!${DECIMAL_POINT}|${DECIMAL_COMMA_INSIDE_A_LINE})`;
const UNBROKEN_DIGITS = (digits: string) => `(?<!\\d)${NOT_IN_A_DECIMAL}(${digits})(?!\\d)`;
const SHORTEST_CODE_DIGITS = 4;
const LONGEST_CODE_DIGITS = 8;
const WHOLE_CODE = `#?${NOT_INSIDE_A_NUMBER}(\\d(?:${DIGIT_GAP}?\\d){${SHORTEST_CODE_DIGITS - 1},${LONGEST_CODE_DIGITS - 1}})(?!${DIGIT_GAP}?\\d|[.,]\\d)`;
const DIGIT_WORD = '(?:khong|linh|le|mot|hai|ba|bon|tu|nam|lam|sau|bay|tam|chin|zero|oh|o|one|two|three|four|five|six|seven|eight|nine|\\d)(?![\\p{L}\\p{N}])';
const SPELLED_DIGITS = `(${DIGIT_WORD}(?:[\\s,-]+${DIGIT_WORD}){7,${LONGEST_ID_DIGITS - 1}})`;
const MONTH = 'january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sep|sept|oct|nov|dec';
const DATE =
  `\\d{1,2}\\s*[/.-]\\s*\\d{1,2}\\s*[/.-]\\s*\\d{2,4}|\\d{4}\\s*[/.-]\\s*\\d{1,2}\\s*[/.-]\\s*\\d{1,2}` +
  `|\\d{1,2}\\s+thang\\s+\\d{1,2}(?:\\s*(?:,|nam)\\s*\\d{4})?|\\d{1,2}(?:st|nd|rd|th)?\\s+(?:of\\s+)?(?:${MONTH})\\.?,?\\s+\\d{4}` +
  `|(?:${MONTH})\\.?\\s+\\d{1,2}(?:st|nd|rd|th)?,?\\s+\\d{4}|(?:19|20)\\d{2}`;

const LOCAL = '(?<![\\p{L}\\p{N}._%+-])[\\p{L}\\p{N}._%+-]+';
const LABEL = '[\\p{L}\\p{N}-]+';
const DOT_WORD = '(?:\\s*[\\[({<]\\s*(?:dot|cham|\\.)\\s*[\\])}>]\\s*|\\s+(?:dot|cham)\\s+)';
const DOT = `(?:${DOT_WORD}|\\.)`;

const g = (source: string) => new RegExp(source, 'giud');

interface Rule {
  kind: Kind;
  pattern: RegExp;
  accept?: (secret: string) => boolean;
}

const NOT_A_SECRET = /^(?:gi|what|bao|nhieu|sai|wrong|dung|correct|the|my|your|of|for|to|a|an|de|cua|cong|portal|account|tai|khoan|moi|new|old|cu|bi|khoa|locked|expired|het|han|forgotten|quen)$/u;
const TRAILING_PUNCTUATION_RUN = /(?<![.,;:!?)\]}])[.,;:!?)\]}]+$/u;
const trimEnd = (s: string) => s.replace(TRAILING_PUNCTUATION_RUN, '');
const SHORTEST_SECRET = 4;
const strongSecret = (s: string) => {
  const token = trimEnd(s);
  return !!token && !NOT_A_SECRET.test(token) && (token.length >= SHORTEST_SECRET || /[\d\W]/u.test(token));
};
const weakSecret = (s: string) => {
  const token = trimEnd(s);
  return /[\d\p{P}\p{S}]/u.test(token) && token.length >= SHORTEST_SECRET;
};
const SHORTEST_SHAPED_PASSWORD = 6;
const plainSecret = (s: string) => /\d/.test(s) && trimEnd(s).length >= SHORTEST_SHAPED_PASSWORD;
const HAS_PASSWORD_MARKS = (s: string) => s.length >= SHORTEST_SHAPED_PASSWORD && /\p{L}/u.test(s) && /\d/.test(s) && /[!@#$%^&*_+=?~-]/.test(s);
const PASSWORD_SHAPE = (token: string) => HAS_PASSWORD_MARKS(token) && !/[[\]/]/.test(token);
export const CHARS_AFTER_LOGIN_CUE = 80;

const PIECES_OF_A_RUN = /[^"'“”‘’(){}<>,;]+/gu;
const LEADING_WRAPPERS = /^[[(){}<>,;:="'“”‘’]+/u;
const TRAILING_WRAPPERS = /(?<![.,;:!?()\]{}<>"'“”‘’])[.,;:!?()\]{}<>"'“”‘’]+$/u;
const unwrap = (run: string) => run.replace(TRAILING_WRAPPERS, '').replace(LEADING_WRAPPERS, '');
const STUDY_TERM = /^(?:[A-Z]{1,6}\d{1,5}|\d{2}[A-Z]{2,5}\d{0,2}|\d{1,2}h\d{0,2}|\d{1,3}tc|[Oo]ffice365)$/;
const LETTERS_AND_DIGITS = /^(?=.*\p{L})(?=.*\d)[\p{L}\d]{8,}$/u;
const LOWER_CASE_STUDY_CODE = /^(?:[a-z]{2,4}\d{3}|[a-z]{3}\d{5}|\d{2}[a-z]{2,5}\d{0,2})$/;
function pieceIsPassword(piece: string): boolean {
  const core = unwrap(piece);
  if (PASSWORD_SHAPE(core)) return true;
  const mark = /[=!?]/.exec(piece.replace(core, ''))?.[0] ?? '';
  if (STUDY_TERM.test(core) || (['', '?'].includes(mark) && LOWER_CASE_STUDY_CODE.test(core))) return false;
  return LETTERS_AND_DIGITS.test(core) || PASSWORD_SHAPE(core + mark);
}
function holdsPassword(run: string, piecesStartBefore: number): boolean {
  if (run.length < SHORTEST_SHAPED_PASSWORD || !/\d/.test(run)) return false;
  if (PASSWORD_SHAPE(unwrap(run))) return true;
  for (const piece of run.matchAll(PIECES_OF_A_RUN)) {
    if (piece.index >= piecesStartBefore) break;
    if (pieceIsPassword(piece[0])) return true;
  }
  return false;
}

const WORDS_AFTER_WEAK_CUE = 3;
const WORDS_AFTER_ID_CUE = 4;

const RULES: Rule[] = [
  { kind: 'code', pattern: g(`${cue(CODE_CUE)}${filler(6)}(?:${SEPARATOR}(?:${QUOTED}|${WHOLE_CODE}|${BARE})|${SPACE_OR_COMMA}+(?:${QUOTED}|${WHOLE_CODE}))`), accept: strongSecret },
  { kind: 'password', pattern: g(`${cue(STRONG_CUE)}${filler(WORDS_BEFORE_SEPARATOR)}(?:${SEPARATOR}(?:${QUOTED}|${BARE})|${SPACE_OR_COMMA}+${QUOTED})`), accept: strongSecret },
  { kind: 'password', pattern: g(`${cue(STRONG_CUE)}${POSSESSIVE}?\\s+${BARE}`), accept: plainSecret },
  { kind: 'password', pattern: g(`${cue(WEAK_CUE)}${filler(WORDS_AFTER_WEAK_CUE)}(?:${SEPARATOR}(?:${QUOTED}|${BARE})|${SPACE_OR_COMMA}+${QUOTED})`), accept: weakSecret },
  { kind: 'email', pattern: g(`(${LOCAL}\\s*[\\[({<]\\s*at\\s*[\\])}>]\\s*${LABEL}(?:${DOT}${LABEL})+)`) },
  { kind: 'email', pattern: g(`(${LOCAL}\\s+at\\s+${LABEL}(?:${DOT}${LABEL})*${DOT_WORD}${LABEL}(?:${DOT}${LABEL})*)`) },
  { kind: 'email', pattern: g(`(${LOCAL}\\s*@\\s*${LABEL}(?:\\.${LABEL})+)`) },
  { kind: 'dateOfBirth', pattern: g(`${cue(DOB_CUE)}(?:\\s+(?:la|is|on|in|vao|ngay|nam|:)(?!${L}))?(?:\\s*:)?\\s*(${DATE})(?![\\d])`) },
  { kind: 'nationalId', pattern: g(`${cue(NATIONAL_ID_CUE)}${filler(WORDS_AFTER_ID_CUE)}(?:${ID_SEPARATOR})?${SPACE_OR_COMMA}*${WHOLE_DIGIT_RUN(FEWEST_DIGITS_AFTER_NATIONAL_ID_CUE)}`) },
  { kind: 'nationalId', pattern: g(`${cue(NATIONAL_ID_CUE)}${filler(WORDS_AFTER_ID_CUE)}(?:${ID_SEPARATOR})?${SPACE_OR_COMMA}*${WIDE_DIGIT_RUN(FEWEST_DIGITS_AFTER_NATIONAL_ID_CUE)}`) },
  { kind: 'studentId', pattern: g(`${cue(ID_CUE)}(?:\\s*cua(?:\\s+${WORD_AND_ITS_COMMAS})?)?(?:${ID_SEPARATOR})?\\s*${WHOLE_DIGIT_RUN(FEWEST_DIGITS_AFTER_STUDENT_ID_CUE)}`) },
  { kind: 'studentId', pattern: g(`${cue(ID_CUE)}(?:\\s*cua(?:\\s+(?!\\d)${WORD_AND_ITS_COMMAS})?)?(?:${ID_SEPARATOR})?\\s*${NOT_SCHOOL_YEARS}${WIDE_DIGIT_RUN(FEWEST_DIGITS_AFTER_STUDENT_ID_CUE)}`) },
  { kind: 'studentId', pattern: g(`${cue(ID_CUE)}(?:${COHORT}|${filler(WORDS_AFTER_ID_CUE)}${SEPARATOR})${ID_IN_LONG_GROUPS}`) },
  { kind: 'nationalId', pattern: g(`${cue(NATIONAL_ID_CUE)}${filler(WORDS_AFTER_ID_CUE)}(?:${ID_SEPARATOR})?${SPACE_OR_COMMA}*${SPELLED_DIGITS}`) },
  { kind: 'studentId', pattern: g(`${cue(ID_CUE)}${filler(WORDS_AFTER_ID_CUE)}(?:${ID_SEPARATOR})?${SPACE_OR_COMMA}*${SPELLED_DIGITS}`) },
  { kind: 'phone', pattern: g(`(?<![\\d.,])${PHONE}`) },
  { kind: 'phone', pattern: g(`(?<=[^\\d][.,])${PHONE}`) },
  { kind: 'phone', pattern: g(UNBROKEN_DIGITS('(?:84|0)\\d{9,10}')) },
  { kind: 'nationalId', pattern: g(UNBROKEN_DIGITS('\\d{11,}')) },
  { kind: 'studentId', pattern: g(UNBROKEN_DIGITS('\\d{8,10}')) },
];

const DIGIT_GROUPS = /(?<![\d.,/-])\d{1,4}(?:[ -]\d{1,4}){2,}(?![\d]|[.,]\d)/g;
const FEWEST_DIGITS_IN_GROUPS = 9;
const NATIONAL_ID_DIGITS = 12;
const FEWEST_PHONE_DIGITS = 10;
const LOGIN_START = g(cue(LOGIN_CUE));
const ADDRESS_START = g(cue(ADDRESS_CUE));
const ADDRESS_PART =
  /^\s*(?:\d+[a-z]?(?:\/\d+)*\s+\S|so\s+\d|[pq]\.?\d|(?:duong|pho|phuong|quan|huyen|xa|thi xa|thi tran|tinh|thanh pho|tp|hem|ngo|ngach|kiet|ap|khu pho|kp|chung cu|toa|street|st|road|rd|avenue|ave|lane|alley|ward|district|dist|city|province|village|block|apartment|apt)(?![\p{L}]))/u;
const ADDRESS_PART_BREAK = /[,;!?\n]|\.(?!\d)/gu;
const ADDRESS_SEPARATOR = `${SPACE_OR_COMMA}*(?:(?:la|is)(?!${L})|:)`;
const SEPARATOR_RIGHT_AFTER_CUE = new RegExp(`^(?:${ADDRESS_SEPARATOR})?\\s*`, 'u');
const BLANK = '\\s';
const WORDS_THEN_SEPARATOR = new RegExp(`^${filler(WORDS_BEFORE_SEPARATOR, BLANK)}${ADDRESS_SEPARATOR}\\s*`, 'u');

type Span = [start: number, end: number, kind: Kind];

function restFrom(rest: RegExp, input: string, from: number): string {
  rest.lastIndex = from;
  return rest.exec(input)![0];
}

function secretSpan(match: RegExpExecArray, accept?: (s: string) => boolean): [number, number] | undefined {
  for (let i = 1; i < match.length; i++) {
    const group = match[i];
    if (group === undefined || !match.indices?.[i]) continue;
    const [start, end] = match.indices[i]!;
    if (!accept) return [start, start + trimEnd(group).length || end];
    const beforeQuote = group.length >= LONGEST_CAPTURE ? group + restFrom(REST_OF_BARE, match.input, end) : group;
    if (!accept(beforeQuote)) return undefined;
    const run = beforeQuote + restFrom(REST_OF_RUN, match.input, start + beforeQuote.length);
    return [start, start + Math.max(trimEnd(beforeQuote).length, run.replace(TRAILING_WRAPPERS, '').length)];
  }
  return undefined;
}

const continuesAddress = (part: string) => !/^[;.!?\n]/.test(part) && ADDRESS_PART.test(part.replace(/^,/, ''));

function firstAbove(sorted: number[], value: number): number {
  let low = 0;
  let high = sorted.length;
  while (low < high) {
    const middle = Math.floor((low + high) / 2);
    if (sorted[middle]! > value) high = middle;
    else low = middle + 1;
  }
  return low;
}

function addressEnds(view: string): (start: number) => number {
  const boundaries = [...Array.from(view.matchAll(ADDRESS_PART_BREAK), (m) => m.index), view.length];
  const runEnds: number[] = [];
  for (let i = boundaries.length - 1; i >= 0; i--)
    runEnds[i] = continuesAddress(view.slice(boundaries[i], boundaries[i + 1])) ? runEnds[i + 1]! : boundaries[i]!;
  return (start) => {
    const next = firstAbove(boundaries, start);
    let end = continuesAddress(view.slice(start, boundaries[next])) ? runEnds[next]! : start;
    while (end > start && /\s/.test(view[end - 1]!)) end--;
    return end;
  };
}

function* ruleSpans(view: string): Generator<Span> {
  for (const { kind, pattern, accept } of RULES)
    for (const match of view.matchAll(pattern)) {
      const span = secretSpan(match as RegExpExecArray, accept);
      if (span) yield [...span, kind];
    }
}

function* addressSpans(view: string): Generator<Span> {
  const addressEnd = addressEnds(view);
  for (const match of view.matchAll(ADDRESS_START)) {
    const cueEnd = match.index + match[0].length;
    for (const lead of [SEPARATOR_RIGHT_AFTER_CUE, WORDS_THEN_SEPARATOR]) {
      const skipped = lead.exec(view.slice(cueEnd));
      if (!skipped) continue;
      const start = cueEnd + skipped[0].length;
      const end = addressEnd(start);
      if (end <= start) continue;
      yield [start, end, 'address'];
      break;
    }
  }
}

function kindOfDigitGroups(groups: string[]): Kind | undefined {
  const digits = groups.join('');
  const mixed = groups.some((d) => d.length === 1) && groups.some((d) => d.length > 1);
  if (digits.length < FEWEST_DIGITS_IN_GROUPS || mixed || groups.some((d) => /^(?:19|20)\d\d$/.test(d))) return undefined;
  if (digits.length === NATIONAL_ID_DIGITS) return 'nationalId';
  return /^(?:0|84)/.test(digits) && digits.length >= FEWEST_PHONE_DIGITS ? 'phone' : 'studentId';
}

function* digitGroupSpans(view: string): Generator<Span> {
  for (const match of view.matchAll(DIGIT_GROUPS)) {
    const kind = kindOfDigitGroups(match[0].split(/[ -]/));
    if (kind) yield [match.index, match.index + match[0].length, kind];
  }
}

function loginWindowEnd(view: string, from: number): number {
  const stop = view.slice(from, from + CHARS_AFTER_LOGIN_CUE + 1).search(/[.!?\n](?:\s|$)/);
  return from + (stop < 0 ? CHARS_AFTER_LOGIN_CUE : stop);
}

function* passwordsNearLogin(text: string, view: string): Generator<Span> {
  for (const match of view.matchAll(LOGIN_START)) {
    const from = match.index + match[0].length;
    const windowEnd = loginWindowEnd(view, from);
    const runs = /\S+/gu;
    runs.lastIndex = from;
    for (let run = runs.exec(text); run && run.index < windowEnd; run = runs.exec(text)) {
      if (!holdsPassword(run[0], windowEnd - run.index)) continue;
      const secret = unwrap(run[0]);
      const start = run.index + run[0].indexOf(secret);
      yield [start, start + secret.length, 'password'];
    }
  }
}

function* foundSpans(text: string, view: string): Generator<Span> {
  yield* ruleSpans(view);
  yield* addressSpans(view);
  yield* digitGroupSpans(view);
  yield* passwordsNearLogin(text, view);
}

function mergeSpans(found: Iterable<Span>): Span[] {
  let merged: Span[] = [];
  for (const [start, end, kind] of found) {
    if (end <= start || merged.some(([a, b]) => a <= start && end <= b)) continue;
    const overlaps = ([a, b]: Span) => a < end && start < b;
    const joined: Span[] = [...merged.filter(overlaps), [start, end, kind]];
    const kinds = joined.map(([, , k]) => k);
    merged = merged.filter((span) => !overlaps(span));
    merged.push([Math.min(...joined.map(([a]) => a)), Math.max(...joined.map(([, b]) => b)), kinds.includes('password') ? 'password' : kinds[0]!]);
  }
  return merged.sort(([a], [b]) => a - b);
}

export function redactPersonalData(text: string): { text: string; redacted: boolean } {
  const view = foldKeepingLength(text);
  const spans = mergeSpans(foundSpans(text, view));
  let out = text;
  for (const [start, end, kind] of spans.toReversed()) out = `${out.slice(0, start)}${PLACEHOLDERS[kind]}${out.slice(end)}`;
  return { text: out, redacted: spans.length > 0 };
}
