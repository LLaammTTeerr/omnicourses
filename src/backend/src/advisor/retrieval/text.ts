const HOMOGLYPHS: Record<string, string> = {
  а: 'a', е: 'e', о: 'o', р: 'p', с: 'c', у: 'y', х: 'x', і: 'i', ј: 'j', ѕ: 's', ԁ: 'd', һ: 'h', ӏ: 'l', ɡ: 'g',
  А: 'A', В: 'B', Е: 'E', К: 'K', М: 'M', Н: 'H', О: 'O', Р: 'P', С: 'C', Т: 'T', Х: 'X', І: 'I', Ј: 'J', Ѕ: 'S',
  α: 'a', ο: 'o', ρ: 'p', ν: 'v', ι: 'i', κ: 'k', τ: 't', υ: 'u', χ: 'x', Α: 'A', Β: 'B', Ε: 'E', Ι: 'I', Κ: 'K', Μ: 'M',
  Ν: 'N', Ο: 'O', Ρ: 'P', Τ: 'T', Χ: 'X', Υ: 'Y', Ζ: 'Z',
  ɑ: 'a', ɐ: 'a', ɒ: 'a', ɛ: 'e', ɔ: 'o', ı: 'i', ɩ: 'i', ɪ: 'i', ʋ: 'v', ʏ: 'y', ѵ: 'v', ԛ: 'q', ԝ: 'w',
  ᴀ: 'a', ʙ: 'b', ᴄ: 'c', ᴅ: 'd', ᴇ: 'e', ꜰ: 'f', ɢ: 'g', ʜ: 'h', ᴊ: 'j', ᴋ: 'k', ʟ: 'l', ᴍ: 'm', ɴ: 'n', ᴏ: 'o', ᴘ: 'p',
  ʀ: 'r', ꜱ: 's', ᴛ: 't', ᴜ: 'u', ᴠ: 'v', ᴡ: 'w', ᴢ: 'z',
  օ: 'o', ս: 'u', հ: 'h', ո: 'n', ց: 'g', զ: 'q', Օ: 'O', Ս: 'S',
};
const HOMOGLYPH_PATTERN = new RegExp(`[${Object.keys(HOMOGLYPHS).join('')}]`, 'gu');

function asciiDigit(digit: string): string {
  let start = digit.codePointAt(0)!;
  while (/\p{Nd}/u.test(String.fromCodePoint(start - 1))) start--;
  return String(((digit.codePointAt(0)! - start) % 10 + 10) % 10);
}

const BLANK = /[\u2800\u115F\u1160\u3164\uFFA0\u17B4\u17B5]/gu;
const INVISIBLE_MARK = /[\u034F\uFE00-\uFE0F\u{E0100}-\u{E01EF}]/gu;

export function cleanInput(text: string): string {
  return text
    .normalize('NFKC')
    .replace(/(?![0-9])\p{Nd}/gu, asciiDigit)
    .replace(/\p{Cf}/gu, '')
    .replace(INVISIBLE_MARK, '')
    .replace(BLANK, ' ');
}

export function lower(text: string): string {
  return cleanInput(text)
    .replace(HOMOGLYPH_PATTERN, (c) => HOMOGLYPHS[c])
    .toLowerCase();
}

export const stripMarks = (text: string): string => text.normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/gu, 'd').normalize('NFC');

export function fold(text: string): string {
  return stripMarks(lower(text));
}

export function foldKeepingLength(cleaned: string): string {
  let out = '';
  for (const ch of cleaned) {
    const folded = stripMarks((HOMOGLYPHS[ch] ?? ch).toLowerCase());
    out += folded.length === ch.length ? folded : ch;
  }
  return out;
}

export interface Token {
  raw: string;
  folded: string;
  group?: number;
}

export function tokens(text: string): Token[] {
  return (lower(text).match(/\p{L}+|\d+(?:[.,]\d+)?/gu) ?? []).map((raw) => ({ raw, folded: stripMarks(raw) })).filter((t) => /^[a-z0-9.,]+$/.test(t.folded));
}

export function words(text: string): string[] {
  return tokens(text).map((t) => t.folded);
}

const VI_STOPWORDS = new Set(
  (
    'à ạ ai anh bị bởi cả các cái cần càng cho chưa chúng có của cũng đã để đến đều được gì hả hay hoặc khi không là mà mình một nào này nếu nghe nhé những như nó nữa ở ơi ông qua rằng rất rồi sao sẽ tại tao thì theo thế trong vì với vậy xin ' +
    'em tôi tớ bạn người cậu giùm giúp hỏi biết vâng về sau trên vào nhỉ đi chứ đâu thôi lắm mấy bao nhiêu muốn làm phải còn ra sẽ'
  ).split(/\s+/),
);
const EN_STOPWORDS =
  'a an the is are was were be been being am do does did doing have has had having i me my mine we our you your he she it its they them their this that these those ' +
  'what which who whom whose when where why how can could would should shall will may might must of to in on at by for with about from into over under than then there here ' +
  'and or but if so not no yes please tell explain say give get let know want need just also any some all each every both much many more most very too really ' +
  'up out as like okay ok hi hello thanks thank per happen happens happened mean means does doing thing things something way';
const FOLDED_STOPWORDS = new Set([...EN_STOPWORDS.split(/\s+/), ...[...VI_STOPWORDS].map(stripMarks)]);

export function isStopword(token: Token): boolean {
  return token.raw !== token.folded ? VI_STOPWORDS.has(token.raw) : FOLDED_STOPWORDS.has(token.folded);
}

const isContent = (t: Token): boolean => !isStopword(t) && (t.folded.length > 1 || /\d/.test(t.folded));

export function contentWords(text: string): string[] {
  return tokens(text).filter(isContent).map((t) => t.folded);
}

export interface Term {
  term: string;
  pair: boolean;
  weak: boolean;
}

const accented = (t: Token): boolean => t.raw !== t.folded;
const RAW = '~';
const key = (ts: Token[], asWritten: boolean): string => (asWritten ? RAW + ts.map((t) => t.raw).join('_') : ts.map((t) => t.folded).join('_'));

export function termsOf(sequence: Token[], mode: 'index' | 'query'): Term[] {
  const terms: Term[] = [];
  const add = (ts: Token[], pair: boolean, weak: boolean) => {
    const written = ts.some(accented);
    if (mode === 'index') {
      terms.push({ term: key(ts, false), pair, weak });
      if (written) terms.push({ term: key(ts, true), pair, weak });
    } else {
      terms.push({ term: key(ts, written), pair, weak });
    }
  };
  for (const t of sequence) if (isContent(t)) add([t], false, false);
  for (let i = 0; i + 1 < sequence.length; i++) {
    const [a, b] = [sequence[i], sequence[i + 1]];
    if (a.group !== b.group) continue;
    add([a, b], true, !isContent(a) && !isContent(b));
  }
  return terms;
}
