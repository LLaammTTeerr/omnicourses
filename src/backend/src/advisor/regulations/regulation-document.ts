export interface RegulationSource {
  id: string;
  title: string;
  shortName: string;
  decision: { number: string; date: string; text: string };
  issuer: string;
  sourceUrl: string;
  pdf: { sha256: string; pages: number };
  textLayer: { command: string; tool: string; sha256: string };
  notes: string[];
}

interface Clause {
  id: string;
  label: string;
  level: 'article' | 'khoan' | 'diem';
  chapter: { number: string; title: string };
  article: { number: number; title: string };
  khoan: number | null;
  diem: string | null;
  pages: number[];
  text: string;
  note?: string;
}

export interface RegulationDocument extends RegulationSource {
  preamble: string;
  clauses: Clause[];
  closing: string;
}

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
