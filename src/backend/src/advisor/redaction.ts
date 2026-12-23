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

const STRONG_CUE = 'mat khau|mat ma|password|passwd|passcode|pass word|secret|credentials?';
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
const strongSecret = (s: string) => {
  const token = trimEnd(s);
  return !!token && !NOT_A_SECRET.test(token) && (token.length >= 4 || /[\d\W]/u.test(token));
};
const weakSecret = (s: string) => {
  const token = trimEnd(s);
  return /[\d\p{P}\p{S}]/u.test(token) && token.length >= 4;
};
const SHORTEST_SHAPED_PASSWORD = 6;
const HAS_PASSWORD_MARKS = (s: string) => s.length >= SHORTEST_SHAPED_PASSWORD && /\p{L}/u.test(s) && /\d/.test(s) && /[!@#$%^&*_+=?~-]/.test(s);
const PASSWORD_SHAPE = (token: string) => HAS_PASSWORD_MARKS(token) && !/[[\]/]/.test(token);
export const CHARS_AFTER_LOGIN_CUE = 80;

const PIECES_OF_A_RUN = /[^"'“”‘’(){}<>,;]+/gu;
const LEADING_WRAPPERS = /^[[(){}<>,;:="'“”‘’]+/u;
const TRAILING_WRAPPERS = /(?<![.,;:!?()\]{}<>"'“”‘’])[.,;:!?()\]{}<>"'“”‘’]+$/u;
const unwrap = (run: string) => run.replace(TRAILING_WRAPPERS, '').replace(LEADING_WRAPPERS, '');
function holdsPassword(run: string, piecesStartBefore: number): boolean {
  if (!HAS_PASSWORD_MARKS(run)) return false;
  if (PASSWORD_SHAPE(unwrap(run))) return true;
  for (const piece of run.matchAll(PIECES_OF_A_RUN)) {
    if (piece.index >= piecesStartBefore) break;
    if (PASSWORD_SHAPE(unwrap(piece[0]))) return true;
  }
  return false;
}

const RULES: Rule[] = [
  { kind: 'code', pattern: g(`${cue(CODE_CUE)}${filler(6)}(?:${SEPARATOR}(?:${QUOTED}|${WHOLE_CODE}|${BARE})|${SPACE_OR_COMMA}+(?:${QUOTED}|${WHOLE_CODE}))`), accept: strongSecret },
  { kind: 'password', pattern: g(`${cue(STRONG_CUE)}${filler(WORDS_BEFORE_SEPARATOR)}(?:${SEPARATOR}(?:${QUOTED}|${BARE})|${SPACE_OR_COMMA}+${QUOTED})`), accept: strongSecret },
  { kind: 'password', pattern: g(`${cue(WEAK_CUE)}${filler(3)}(?:${SEPARATOR}(?:${QUOTED}|${BARE})|${SPACE_OR_COMMA}+${QUOTED})`), accept: weakSecret },
  { kind: 'email', pattern: g(`(${LOCAL}\\s*[\\[({<]\\s*at\\s*[\\])}>]\\s*${LABEL}(?:${DOT}${LABEL})+)`) },
  { kind: 'email', pattern: g(`(${LOCAL}\\s+at\\s+${LABEL}(?:${DOT}${LABEL})*${DOT_WORD}${LABEL}(?:${DOT}${LABEL})*)`) },
  { kind: 'email', pattern: g(`(${LOCAL}\\s*@\\s*${LABEL}(?:\\.${LABEL})+)`) },
  { kind: 'dateOfBirth', pattern: g(`${cue(DOB_CUE)}(?:\\s+(?:la|is|on|in|vao|ngay|nam|:)(?!${L}))?(?:\\s*:)?\\s*(${DATE})(?![\\d])`) },
  { kind: 'nationalId', pattern: g(`${cue(NATIONAL_ID_CUE)}${filler(4)}(?:${ID_SEPARATOR})?${SPACE_OR_COMMA}*${WHOLE_DIGIT_RUN(FEWEST_DIGITS_AFTER_NATIONAL_ID_CUE)}`) },
  { kind: 'studentId', pattern: g(`${cue(ID_CUE)}(?:\\s*cua(?:\\s+${WORD_AND_ITS_COMMAS})?)?(?:${ID_SEPARATOR})?\\s*${WHOLE_DIGIT_RUN(FEWEST_DIGITS_AFTER_STUDENT_ID_CUE)}`) },
  { kind: 'nationalId', pattern: g(`${cue(NATIONAL_ID_CUE)}${filler(4)}(?:${ID_SEPARATOR})?${SPACE_OR_COMMA}*${SPELLED_DIGITS}`) },
  { kind: 'studentId', pattern: g(`${cue(ID_CUE)}${filler(4)}(?:${ID_SEPARATOR})?${SPACE_OR_COMMA}*${SPELLED_DIGITS}`) },
  { kind: 'phone', pattern: g(`(?<![\\d.,])((?:\\(\\s*\\+?84\\s*\\)|\\+?84|0)(?:[\\s./-]?\\d){9,10})(?![\\d]|[.,]\\d)`) },
  { kind: 'nationalId', pattern: g(`(?<![\\d.,/-])(\\d{12})(?![\\d]|[.,]\\d)`) },
  { kind: 'studentId', pattern: g(`(?<![\\d.,/-])(\\d{8,10})(?![\\d]|[.,]\\d)`) },
];

const DIGIT_GROUPS = /(?<![\d.,/-])\d{1,4}(?:[ -]\d{1,4}){2,}(?![\d]|[.,]\d)/g;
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

function spansOf(text: string, view: string): Span[] {
  const spans: Span[] = [];
  const take = (s: number, e: number, kind: Kind) => {
    if (e <= s || spans.some(([a, b]) => a <= s && e <= b)) return;
    const overlapping = spans.filter(([a, b]) => a < e && s < b);
    for (const span of overlapping) spans.splice(spans.indexOf(span), 1);
    const kinds = [...overlapping.map(([, , k]) => k), kind];
    spans.push([Math.min(s, ...overlapping.map(([a]) => a)), Math.max(e, ...overlapping.map(([, b]) => b)), kinds.includes('password') ? 'password' : kinds[0]!]);
  };

  for (const { kind, pattern, accept } of RULES) {
    for (const m of view.matchAll(pattern)) {
      const span = secretSpan(m as RegExpExecArray, accept);
      if (span) take(span[0], span[1], kind);
    }
  }
  const addressEnd = addressEnds(view);
  for (const m of view.matchAll(ADDRESS_START)) {
    const cueEnd = m.index + m[0].length;
    for (const lead of [SEPARATOR_RIGHT_AFTER_CUE, WORDS_THEN_SEPARATOR]) {
      const skipped = lead.exec(view.slice(cueEnd));
      if (!skipped) continue;
      const start = cueEnd + skipped[0].length;
      const end = addressEnd(start);
      take(start, end, 'address');
      if (end > start) break;
    }
  }
  for (const m of view.matchAll(DIGIT_GROUPS)) {
    const groups = m[0].split(/[ -]/);
    const digits = groups.join('');
    const mixed = groups.some((d) => d.length === 1) && groups.some((d) => d.length > 1);
    if (digits.length < 9 || mixed || groups.some((d) => /^(?:19|20)\d\d$/.test(d))) continue;
    const kind: Kind = digits.length === 12 ? 'nationalId' : /^(?:0|84)/.test(digits) && digits.length >= 10 ? 'phone' : 'studentId';
    take(m.index, m.index + m[0].length, kind);
  }
  for (const m of view.matchAll(g(cue(LOGIN_CUE)))) {
    const from = m.index + m[0].length;
    const stop = view.slice(from, from + CHARS_AFTER_LOGIN_CUE + 1).search(/[.!?\n](?:\s|$)/);
    const windowEnd = from + (stop < 0 ? CHARS_AFTER_LOGIN_CUE : stop);
    const runs = /\S+/gu;
    runs.lastIndex = from;
    for (let run = runs.exec(text); run && run.index < windowEnd; run = runs.exec(text)) {
      if (!holdsPassword(run[0], windowEnd - run.index)) continue;
      const secret = unwrap(run[0]);
      const at = run.index + run[0].indexOf(secret);
      take(at, at + secret.length, 'password');
    }
  }
  return spans.sort((a, b) => a[0] - b[0]);
}

export function redactPersonalData(text: string): { text: string; redacted: boolean } {
  const view = foldKeepingLength(text);
  const spans = spansOf(text, view);
  let out = text;
  for (const [start, end, kind] of [...spans].reverse()) out = `${out.slice(0, start)}${PLACEHOLDERS[kind]}${out.slice(end)}`;
  return { text: out, redacted: spans.length > 0 };
}
