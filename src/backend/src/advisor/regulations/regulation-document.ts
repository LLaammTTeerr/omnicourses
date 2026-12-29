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
