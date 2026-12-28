const ORDINALS = ['', '', 'thứ hai', 'thứ ba', 'thứ tư'];

const LABEL =
  /^Điều (\d+)(?:, khoản (\d+)(?: \((thứ hai|thứ ba|thứ tư)\))?(?:, điểm ([a-zđ])(?: \((thứ hai|thứ ba|thứ tư)\))?)?)?$/u;

interface ParsedLabel {
  article: number;
  khoan: number | null;
  khoanOccurrence: number;
  diem: string | null;
  diemOccurrence: number;
}

const idLetter = (letter: string): string => (letter === 'đ' ? 'dd' : letter);
const repeat = (occurrence: number): string => (occurrence > 1 ? `-${occurrence}` : '');

export function parseLabel(label: string): ParsedLabel | null {
  const match = LABEL.exec(label);
  if (!match) return null;
  return {
    article: Number(match[1]),
    khoan: match[2] === undefined ? null : Number(match[2]),
    khoanOccurrence: match[3] ? ORDINALS.indexOf(match[3]) : 1,
    diem: match[4] ?? null,
    diemOccurrence: match[5] ? ORDINALS.indexOf(match[5]) : 1,
  };
}

export function idFromLabel(documentId: string, label: ParsedLabel): string {
  let id = `${documentId}/d${label.article}`;
  if (label.khoan !== null) id += `/k${label.khoan}${repeat(label.khoanOccurrence)}`;
  if (label.diem !== null) id += `/${idLetter(label.diem)}${repeat(label.diemOccurrence)}`;
  return id;
}
